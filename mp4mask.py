"""Аудиохвост: последние сэмплы AAC подменяются кадром с раскладкой каналов внутри."""

import os
import struct

from mp4boxes import (Mp4Error, _child, _find, _parse, _serialize, _stco_read,
                      _stco_write, _stsc_write, _stsz_info, _stsz_read, _stsz_write)

TAIL_SAMPLES = 4
# AAC raw_data_block: program_config_element с двумя LFE и без основных каналов,
# затем два элемента LFE. Индекс частоты занимает биты 9-12 от начала кадра.
TAIL_FRAME = int.from_bytes(bytes.fromhex("a08000400128006400000350000038"), "big")
TAIL_FRAME_SIZE = 15
AAC_LC = 2


def _sample_tables(trak, media_start, media_end):
    stbl = trak
    for kind in (b"mdia", b"minf", b"stbl"):
        stbl = _child(stbl, kind)
        if stbl is None:
            raise Mp4Error(f"в дорожке нет бокса {kind!r}")
    tables = {kind: _child(stbl, kind) for kind in (b"stsd", b"stsz", b"stts", b"stsc")}
    offsets = [_child(stbl, kind) for kind in (b"stco", b"co64")]
    offsets = [box for box in offsets if box is not None]
    if not all(tables.values()) or len(offsets) != 1:
        raise Mp4Error("неполный или дублирующийся набор таблиц сэмплов")
    offset_box = offsets[0]
    for kind, minimum in ((b"stsd", 8), (b"stsz", 12), (b"stts", 8), (b"stsc", 8)):
        if len(tables[kind]["data"]) < minimum:
            raise Mp4Error(f"обрезана таблица сэмплов {kind!r}")
    if len(offset_box["data"]) < 8:
        raise Mp4Error("обрезана таблица смещений чанков")
    fixed, samples = _stsz_info(tables[b"stsz"])
    expected = 12 if fixed else 12 + samples * 4
    if len(tables[b"stsz"]["data"]) != expected:
        raise Mp4Error("повреждена таблица размеров сэмплов")
    chunk_count = struct.unpack_from(">I", offset_box["data"], 4)[0]
    width = 8 if offset_box["type"] == b"co64" else 4
    if len(offset_box["data"]) != 8 + chunk_count * width:
        raise Mp4Error("повреждена таблица смещений чанков")
    chunks = _stco_read(offset_box)[1]
    entries = {}
    for kind, width, fmt in ((b"stts", 8, ">II"), (b"stsc", 12, ">III")):
        body = tables[kind]["data"]
        count = struct.unpack_from(">I", body, 4)[0]
        if len(body) != 8 + count * width:
            raise Mp4Error(f"повреждена таблица сэмплов {kind!r}")
        entries[kind] = [struct.unpack_from(fmt, body, 8 + i * width) for i in range(count)]
    if sum(count for count, _ in entries[b"stts"]) != samples:
        raise Mp4Error("число сэмплов в таблицах времени и размеров не совпадает")
    if samples == 0:
        if chunks or entries[b"stsc"]:
            raise Mp4Error("у пустой дорожки есть записи чанков")
        return tables, offset_box, chunks, [], samples
    mappings = entries[b"stsc"]
    descriptions = struct.unpack_from(">I", tables[b"stsd"]["data"], 4)[0]
    if not chunks or not mappings or mappings[0][0] != 1:
        raise Mp4Error("нет записи первого чанка")
    previous = 0
    for first, count, description in mappings:
        if first <= previous or first > len(chunks) or count == 0 or not 1 <= description <= descriptions:
            raise Mp4Error("повреждена таблица распределения сэмплов по чанкам")
        previous = first
    sample_index = 0
    mapping_index = 0
    sizes = tables[b"stsz"]["data"]
    chunk_counts = []
    for chunk_index, offset in enumerate(chunks, 1):
        while mapping_index + 1 < len(mappings) and mappings[mapping_index + 1][0] <= chunk_index:
            mapping_index += 1
        chunk_samples = mappings[mapping_index][1]
        if sample_index + chunk_samples > samples:
            raise Mp4Error("чанки ссылаются на несуществующие сэмплы")
        if fixed:
            size = fixed * chunk_samples
        else:
            size = sum(struct.unpack_from(">I", sizes, 12 + index * 4)[0]
                       for index in range(sample_index, sample_index + chunk_samples))
        if offset < media_start or offset + size > media_end:
            raise Mp4Error("реальный чанк выходит за границы медиаданных")
        sample_index += chunk_samples
        chunk_counts.append(chunk_samples)
    if sample_index != samples:
        raise Mp4Error("часть реальных сэмплов не привязана к чанкам")
    return tables, offset_box, chunks, chunk_counts, samples


def _box_size(box):
    if "children" in box:
        payload = sum(_box_size(child) for child in box["children"])
        header = 8
    else:
        payload = len(box["data"])
        header = box["header"]
    if header == 16 or payload + header >= 2 ** 32:
        header = 16
    return payload + header


def _descriptor(data, start, end):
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
    return data[start], position, position + size


def _aac_rate_index(stsd):
    data = stsd["data"]
    if struct.unpack_from(">I", data, 4)[0] != 1 or data[12:16] != b"mp4a":
        raise Mp4Error(f"нужна одна запись mp4a, найдено {data[12:16]!r}")
    entry_end = 8 + struct.unpack_from(">I", data, 8)[0]
    esds = next((box for box in _parse(data, 44, entry_end) if box["type"] == b"esds"), None)
    if esds is None:
        raise Mp4Error("в описании звука нет бокса esds")
    body = esds["data"]
    kind, position, end = _descriptor(body, 4, len(body))
    if kind != 3:
        raise Mp4Error(f"неожиданный дескриптор esds {kind}")
    kind, position, end = _descriptor(body, position + 3, end)
    if kind != 4:
        raise Mp4Error(f"неожиданный дескриптор esds {kind}")
    kind, position, end = _descriptor(body, position + 13, end)
    if kind != 5 or end - position < 2:
        raise Mp4Error("в esds нет настроек декодера AAC")
    config = struct.unpack_from(">H", body, position)[0]
    object_type, rate_index = config >> 11, config >> 7 & 15
    if object_type != AAC_LC or rate_index > 12:
        raise Mp4Error(f"нужен AAC LC, получен тип {object_type} с индексом частоты {rate_index}")
    return rate_index


def _tail_frame(rate_index):
    return (TAIL_FRAME | rate_index << 107).to_bytes(TAIL_FRAME_SIZE, "big")


def _replace_audio_tail(track):
    tables = track["tables"]
    frame = _tail_frame(_aac_rate_index(tables[b"stsd"]))
    left = track["samples"] - TAIL_SAMPLES
    _stsz_write(tables[b"stsz"], _stsz_read(tables[b"stsz"])[:left] + [TAIL_FRAME_SIZE] * TAIL_SAMPLES)
    chunks, counts = [], []
    for offset, count in zip(track["chunks"], track["counts"]):
        kept = min(count, left)
        if kept == 0:
            break
        chunks.append(offset)
        counts.append(kept)
        left -= kept
    track["chunks"] = chunks
    track["tail"] = True
    _stsc_write(tables[b"stsc"], counts + [TAIL_SAMPLES])
    return frame * TAIL_SAMPLES


def mask_tail(in_path, out_path, tail=True):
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
    if sum(box["size"] for box in tree) != len(data):
        raise Mp4Error("найдены лишние байты за пределами боксов MP4")
    moov, mdat = movies[0], media[0]
    if moov["start"] > mdat["start"]:
        raise Mp4Error("moov должен стоять перед mdat")
    media_start = mdat["start"] + mdat["header"]
    media_end = mdat["start"] + mdat["size"]
    tracks, audio, video = [], [], []
    for trak in _find(moov["children"], b"trak"):
        mdia = _child(trak, b"mdia")
        hdlr = _child(mdia, b"hdlr") if mdia else None
        if hdlr is None or len(hdlr["data"]) < 12:
            raise Mp4Error("не указан тип дорожки")
        kind = hdlr["data"][8:12]
        if kind not in (b"vide", b"soun"):
            raise Mp4Error(f"неподдерживаемый тип дорожки {kind!r}")
        tables, offsets, chunks, counts, samples = _sample_tables(trak, media_start, media_end)
        track = {"tables": tables, "offsets": offsets, "chunks": chunks, "counts": counts,
                 "samples": samples, "tail": False}
        tracks.append(track)
        (audio if kind == b"soun" else video).append(track)
    if len(video) != 1 or len(audio) > 1:
        raise Mp4Error(f"нужна одна видеодорожка и не больше одной аудиодорожки, "
                       f"найдено {len(video)} и {len(audio)}")
    tail = tail and bool(audio) and audio[0]["samples"] > TAIL_SAMPLES
    if tail:
        block = _replace_audio_tail(audio[0])
        position = tree.index(moov)
        tree.insert(position + 1, {"type": b"free", "header": 8, "start": moov["start"],
                                   "size": moov["size"], "data": bytes(moov["size"] - 8)})
        tree.append({"type": b"mdat", "header": 8, "start": len(data),
                     "size": 8 + len(block), "data": block})
        for _ in range(len(tracks) + 1):
            shift = _box_size(moov)
            end = sum(_box_size(box) for box in tree[:-1]) + 8
            promoted = False
            for track in tracks:
                offsets = [value + shift for value in track["chunks"]] + ([end] if track["tail"] else [])
                box = track["offsets"]
                if box["type"] == b"stco" and any(value >= 2 ** 32 for value in offsets):
                    box["type"] = b"co64"
                    promoted = True
                _stco_write(box, offsets)
            if not promoted and _box_size(moov) == shift:
                break
        else:
            raise Mp4Error("не удалось пересчитать смещения чанков")
    out_path = os.fspath(out_path)
    tmp_path = out_path + ".part"
    try:
        with open(tmp_path, "wb") as target:
            target.write(_serialize(tree))
        os.replace(tmp_path, out_path)
    except OSError:
        try:
            os.remove(tmp_path)
        except FileNotFoundError:
            pass
        raise
    return {"tail_samples": TAIL_SAMPLES if tail else 0}
