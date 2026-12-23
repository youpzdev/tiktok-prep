"""Маска звука: рядом с обычной дорожкой встаёт её копия с нестандартной раскладкой каналов."""

import copy
import os
import struct

from mp4boxes import Mp4Error, _child, _find, _parse, _serialize

AAC_LC = 2
# AudioSpecificConfig: AAC LC, раскладка 0, внутри program_config_element с одной
# боковой парой каналов. Индекс частоты записан дважды, в битах 5-8 и 22-25.
SIDE_PAIR_CONFIG = 0x1000040040002000
SIDE_PAIR_CONFIG_SIZE = 8


def _descriptor(data, start, end, expected):
    if start >= end or data[start] != expected:
        raise Mp4Error(f"в esds ожидался дескриптор {expected}, найдено {data[start:start + 1].hex() or 'ничего'}")
    size = 0
    position = start + 1
    for _ in range(4):
        if position >= end:
            raise Mp4Error("обрезан дескриптор esds")
        byte = data[position]
        position += 1
        size = size << 7 | byte & 127
        if byte < 128:
            break
    if position + size > end:
        raise Mp4Error("дескриптор esds выходит за границы бокса")
    return position, position + size


def _grow_descriptor(data, start, body, end, delta):
    size = end - body + delta
    width = body - start - 1
    if size >= 1 << 7 * width:
        raise Mp4Error(f"длина {size} не помещается в дескриптор esds шириной {width}")
    for index in range(width):
        more = 128 if index < width - 1 else 0
        data[start + 1 + index] = size >> 7 * (width - 1 - index) & 127 | more


def _side_pair_stsd(stsd):
    data = stsd["data"]
    if struct.unpack_from(">I", data, 4)[0] != 1 or data[12:16] != b"mp4a":
        raise Mp4Error(f"нужна одна запись AAC (mp4a), найдено {data[12:16]!r}")
    entry_end = 8 + struct.unpack_from(">I", data, 8)[0]
    position = 44
    while position + 8 <= entry_end and data[position + 4:position + 8] != b"esds":
        size = struct.unpack_from(">I", data, position)[0]
        if size < 8:
            raise Mp4Error(f"битый бокс в описании звука на позиции {position}")
        position += size
    if position + 8 > entry_end:
        raise Mp4Error("в описании звука нет бокса esds")
    esds = position
    esds_end = esds + struct.unpack_from(">I", data, esds)[0]
    es = esds + 12
    es_body, es_end = _descriptor(data, es, esds_end, 3)
    decoder = es_body + 3
    decoder_body, decoder_end = _descriptor(data, decoder, es_end, 4)
    if data[decoder_body] != 0x40:
        raise Mp4Error(f"нужен AAC, тип звука в esds {data[decoder_body]:#x}")
    config = decoder_body + 13
    config_body, config_end = _descriptor(data, config, decoder_end, 5)
    if config_end - config_body < 2:
        raise Mp4Error("в esds нет настроек декодера AAC")
    head = struct.unpack_from(">H", data, config_body)[0]
    object_type, rate_index, channels = head >> 11, head >> 7 & 15, head >> 3 & 15
    if object_type != AAC_LC or rate_index > 12:
        raise Mp4Error(f"нужен AAC LC, получен тип {object_type} с индексом частоты {rate_index}")
    if channels != 2:
        raise Mp4Error(f"нужен стереозвук, раскладка каналов {channels}")

    side_pair = SIDE_PAIR_CONFIG | rate_index << 55 | rate_index << 38
    delta = SIDE_PAIR_CONFIG_SIZE - (config_end - config_body)
    result = bytearray(data)
    for start, body, end in ((es, es_body, es_end), (decoder, decoder_body, decoder_end),
                             (config, config_body, config_end)):
        _grow_descriptor(result, start, body, end, delta)
    struct.pack_into(">I", result, esds, esds_end - esds + delta)
    struct.pack_into(">I", result, 8, entry_end - 8 + delta)
    result[config_body:config_end] = side_pair.to_bytes(SIDE_PAIR_CONFIG_SIZE, "big")
    return bytes(result)


def _set_track_id(trak, track_id):
    header = _child(trak, b"tkhd")
    offset = 20 if header["data"][0] == 1 else 12
    header["data"] = header["data"][:offset] + struct.pack(">I", track_id) + header["data"][offset + 4:]


def mask_audio(in_path, out_path):
    with open(in_path, "rb") as source:
        data = source.read()
    try:
        tree = _parse(data, 0, len(data))
    except (struct.error, IndexError) as exc:
        raise Mp4Error("обрезан бокс MP4") from exc
    movies = [box for box in tree if box["type"] == b"moov"]
    media = [box for box in tree if box["type"] == b"mdat"]
    if len(movies) != 1 or len(media) != 1:
        raise Mp4Error(f"нужен ровно один moov и один mdat, найдено {len(movies)} и {len(media)}")
    moov = movies[0]
    if moov["start"] < media[0]["start"]:
        raise Mp4Error("moov должен стоять после mdat, иначе съедут смещения чанков")
    tracks = {b"vide": [], b"soun": []}
    for trak in _find(moov["children"], b"trak"):
        kind = next(_find([trak], b"hdlr"))["data"][8:12]
        if kind not in tracks:
            raise Mp4Error(f"неподдерживаемый тип дорожки {kind!r}")
        tracks[kind].append(trak)
    video, audio = tracks[b"vide"], tracks[b"soun"]
    if len(video) != 1 or len(audio) != 1:
        raise Mp4Error(f"нужна одна видеодорожка и одна аудиодорожка, "
                       f"найдено {len(video)} и {len(audio)}")
    clean = copy.deepcopy(audio[0])
    stsd = next(_find(audio, b"stsd"))
    stsd["data"] = _side_pair_stsd(stsd)
    header = _child(moov, b"mvhd")
    track_id = struct.unpack(">I", header["data"][-4:])[0]
    header["data"] = header["data"][:-4] + struct.pack(">I", track_id + 1)
    _set_track_id(clean, track_id)
    last = max(index for index, box in enumerate(moov["children"]) if box["type"] == b"trak")
    moov["children"].insert(last + 1, clean)

    out_path = os.fspath(out_path)
    tmp_path = out_path + ".part"
    try:
        with open(tmp_path, "wb") as target:
            target.write(data[:moov["start"]])
            target.write(_serialize([moov]))
            target.write(data[moov["start"] + moov["size"]:])
        os.replace(tmp_path, out_path)
    except OSError:
        try:
            os.remove(tmp_path)
        except FileNotFoundError:
            pass
        raise
