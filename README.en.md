<div align="center">

<img src="docs/icons/logo.svg" width="96" alt="TikTok Prep logo">

# TikTok crushes. We don't.

[Русский](README.md) · **English**

**TikTok Prep** helps you upload videos to TikTok without quality loss.<br>It prepares the MP4 so your edit doesn't turn into pixel mush after posting.

[![Release](https://img.shields.io/github/v/release/youpzdev/tiktok-prep?style=for-the-badge&label=release&color=ff2a12&labelColor=130302)](https://github.com/youpzdev/tiktok-prep/releases/latest)
![Python 3](https://img.shields.io/badge/python-3-ff2a12?style=for-the-badge&logo=python&logoColor=fff3e4&labelColor=130302)
![ffmpeg](https://img.shields.io/badge/ffmpeg-required-ff2a12?style=for-the-badge&logo=ffmpeg&logoColor=fff3e4&labelColor=130302)
[![Telegram](https://img.shields.io/badge/telegram-youpzdev-ff2a12?style=for-the-badge&logo=telegram&logoColor=fff3e4&labelColor=130302)](https://t.me/youpzlabnsfw)
[![TikTok](https://img.shields.io/badge/tiktok-youpzdev-ff2a12?style=for-the-badge&logo=tiktok&logoColor=fff3e4&labelColor=130302)](https://www.tiktok.com/@youpzdev)

[Run it](#user-content-start) · [Your picture](#user-content-picture) · [Why it works](#user-content-why) · [Limits](#user-content-care) · [The story](#user-content-story)

![Main screen: the letters fall apart into compression blocks and stay sharp under the lens](docs/before-en.jpg)

</div>

> [!IMPORTANT]
> **This is completely free. If someone charged you for it, you got scammed.**

<table>
<tr>
<td width="50%" valign="top"><img src="docs/icons/copy.svg" width="40" alt=""><br><b>Bit for bit</b><br>H.264 up to 1080p60 is copied, nobody touches the picture.</td>
<td width="50%" valign="top"><img src="docs/icons/sliders.svg" width="40" alt=""><br><b>One mode</b><br>No settings, nothing to break. Only the path tested with a real upload is left.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/icons/bolt.svg" width="40" alt=""><br><b>Seconds</b><br>A 50 MB clip was copied in about a second.</td>
<td width="50%" valign="top"><img src="docs/icons/lock.svg" width="40" alt=""><br><b>Stays with you</b><br>No cloud, no telemetry, the video never leaves your computer.</td>
</tr>
</table>

<a id="start"></a>

## <img src="docs/icons/play.svg" width="28" align="top" alt=""> Run it

You need **Python 3** and **ffmpeg with ffprobe**. There are no Python packages
to install, everything runs on the standard library.

```powershell
winget install Gyan.FFmpeg
```

Download the archive from the [latest release](https://github.com/youpzdev/tiktok-prep/releases/latest),
extract it into its own folder and open `start.bat`. The browser opens by itself.

<table>
<tr>
<td><img src="docs/icons/drop.svg" width="28" align="top" alt=""> <b>1. Drop</b><br>Drag files into the window, pick them with the button or take a whole folder.</td>
</tr>
<tr>
<td><img src="docs/icons/film.svg" width="28" align="top" alt=""> <b>2. Process</b><br>Press "Process". You can cancel the queue.</td>
</tr>
<tr>
<td><img src="docs/icons/upload.svg" width="28" align="top" alt=""> <b>3. Upload</b><br>Take the MP4 and upload it through the TikTok website on a computer.</td>
</tr>
</table>

<details>
<summary><b>Console start, port and where ffmpeg is searched</b></summary>

<br>

```powershell
py -3 app.py
```

The default address is `http://127.0.0.1:8765`. If another process holds the
port, the app tries the next ones.

ffmpeg and ffprobe are searched in PATH, the winget install, the `bin/` folder
next to the app and `C:\ffmpeg\bin`.

After an update, close the old server window and open `start.bat` again.
The interface is available in English and Russian.

</details>

<a id="picture"></a>

## <img src="docs/icons/copy.svg" width="28" align="top" alt=""> What happens to the picture

| What you drop | What you get |
|---|---|
| H.264, 8 bit, 4:2:0, up to 1080x1920 and 60 FPS | **A bit for bit copy** |
| 4K, more than 60 FPS, HEVC, VP9 and the rest | One re-encode to H.264, up to 1080p60 |

> [!TIP]
> Export H.264 1080p60 straight from your editor. Then the picture isn't
> touched at all.

The queue shows what happened to each clip: "not re-encoded" or "re-encoded".
Pixels and frames are never invented, 720p30 won't become 1080p60.

![Finished queue: one clip copied without re-encoding, the other re-encoded](docs/after-en.jpg)

## <img src="docs/icons/wave.svg" width="28" align="top" alt=""> What happens to the sound

![Two audio tracks in one file: the first declares a side channel pair, the second is plain stereo](docs/twin-en.jpg)

The file ends up with two audio tracks that read the same data. The first one is
described as a pair of side channels instead of plain stereo, the second stays an
honest copy. The patcher doesn't touch the sound itself, only the MP4 tables. If
the track couldn't be added, you see an error instead of a silent swap.

- Stereo AAC LC at 44.1 or 48 kHz is copied. Mono and everything else is
  converted to stereo AAC 48 kHz.
- If there is no sound, or less than half a second of it, silence is added up to
  the end of the clip: without an audio track there is nothing to twin.

<a id="why"></a>

## <img src="docs/icons/bolt.svg" width="28" align="top" alt=""> Why it works

I don't know TikTok's exact algorithm. Plain ffmpeg picks the first track and
fails when re-encoding it to AAC: `Unsupported channel layout`. My guess is that the server-side re-encode trips over it
the same way, so viewers get the original file. I can't check that from outside.

Claiming that one tag is guaranteed to beat compression, dodge copyright checks
or bring views would be bullshit. What you get here is real uploads that worked
and a specific way to prepare the file. Nobody can guarantee someone else's
algorithm.

## <img src="docs/icons/folder.svg" width="28" align="top" alt=""> Where the result goes

A `tiktok_ready/` folder appears next to the source file with
`<name>_tiktok.mp4` inside. Files uploaded through the browser land in
`incoming/` first, and their results in `incoming/tiktok_ready/`.

Everything is processed on your computer. The app doesn't post anything to
TikTok and doesn't send your video to anyone's server. If something fails, look
for the ffmpeg log in `logs/ffmpeg.log`.

<a id="care"></a>

## <img src="docs/icons/warn.svg" width="28" align="top" alt=""> Keep in mind

Copying takes seconds, re-encoding 4K takes noticeably longer.

Uploading through the website on a computer is tested. I haven't tested this
method through the phone app.

A player may list two audio tracks. That's intended, they sound the same.

Check the published video from another device or account. The local copy and
cache on your phone don't show what everyone else sees. A successfully processed
MP4 doesn't prove that TikTok kept its quality either.

This is an arms race. Today the trick works on a specific upload, tomorrow
TikTok will tweak something. I'm not selling an eternal "make it look great"
button here.

<a id="story"></a>

## <img src="docs/icons/book.svg" width="28" align="top" alt=""> How I got here

Seven attempts, six of them missed or are already dead.

<details>
<summary><b>Read the story</b></summary>

<br>

### The problem

I run a TikTok account and post edits on a certain topic. And I hit the dumbest
problem possible: **TikTok eats quality alive**. It doesn't compress, it eats.
A 4K/60fps video came out as 720p at 30fps at best.

### Looking for a fix

#### Attempt 1 - uploading through TikTok Studio

The dumbest idea, so it came first. A couple of tries later I realised it changes
nothing. The best part: when you upload from your device, the video stays
**in the cache**, so it looks sharp to you and like garbage to everyone else.
Nasty trick.

I googled ready-made tools. Some are paid, some are free but shady: you upload
your video to a random site, nobody explains anything, and after a wait you get
a changed video with a patch applied. The size drops a lot because of compression.

#### Attempt 2 - my own converter

I wrote a converter that cut the bitrate, changed the codec and downgraded the
video to Full HD: from **86 MB to 15 MB**. The bitrate changed too. Surprisingly,
**it didn't help**, the published video still looked like crap.

#### Attempt 3 - inflating the frame counter

I dug into the metadata of patched videos and noticed a pattern: the source has
1073 frames, and the file claims ten times more. I adjusted my tool to do the
same, and quality-wise it worked.

Then another problem showed up: **TikTok started hiding those videos**. The file
is valid, it plays, it uploads, and there are no views. An inflated frame counter
produces something a normal export never has: the declared track duration doesn't
match the actual content. On top of that, ffmpeg honestly signs its work.

#### Attempt 4 - removing the giveaway signatures

I compared the metadata of a working file with my output. Mine had x264 settings,
the ffmpeg signature and custom tags sticking out. The file was literally telling
everyone what processed it. I brought the signatures and the container structure
in line with the working sample.

It's easy to fool yourself here: similar metadata doesn't prove that TikTok will
leave the picture alone. A file can look like an editor export and still get
compressed.

#### Attempt 5 - fake audio samples

Instead of inflating video frames, this one appended fake samples to the real
audio samples. It used to be a separate clone of the track, later everything
lived in one. By default there were ten times more samples. If the source had no
sound, no track appeared out of thin air.

On October 17, 2026 I confirmed a working upload with the Stealth mode, and on
October 18 that Max kept 4K and 120 FPS. By December the trick was dead: TikTok
started cutting quality again.

#### Attempt 6 - the audio tail

In December 2026 I took a file that had gone through without quality loss and
compared it with its source. The video isn't re-encoded at all, every packet
matches. Only the last four audio samples differ: instead of sound there are
15-byte frames with a channel layout made of two subwoofers.

On December 22, 2026 I uploaded a 1080p60 clip processed by this very tool
through the website. The quality stayed.

The method is called obx and comes from the open project
[tiktok-lossless-upload](https://github.com/buwryme/tiktok-lossless-upload)
(MIT, Copyright (c) 2026 miles). The implementation here was my own.

It didn't live long. The day the tail version came out, TikTok tweaked the
algorithm again and the quality went down with it.

#### Attempt 7 - the twin track

I took a working file and compared it with its source once more. The media data
matched to the byte, so there's no need to damage the sound anymore. The whole
difference is in the description: there are two audio tracks now, and the first
one declares a side channel pair instead of stereo.

From the same source my patcher built the same file, byte for byte. On December
24, 2026 I uploaded a 1080x1080 60 FPS clip processed by this tool through the
website. The quality is perfect.

</details>

## <img src="docs/icons/scale.svg" width="28" align="top" alt=""> License

The project is released under a [non-commercial license](LICENSE).
Personal, educational and research use is allowed. Selling, monetization, use in
commercial services, for business or for paying clients requires written
permission from the author.

Commercial license: [Telegram](https://t.me/youpzlabnsfw).
Copyright (c) 2026 youpzdev. All rights reserved.
