# soundfile

`soundfile` 把音频文件读成 NumPy 数组，也把数组写回文件。底层是 libsndfile，WAV、FLAC、OGG、MP3 都能用。数据按帧计：一个采样时刻是一帧，这一帧里有几个数就有几个声道。

下面按 soundfile 0.14、Python 3.12 写。安装：

```bash
uv add soundfile
```

```python
import soundfile as sf
```

发行包里带了 libsndfile。`sf.__libsndfile_version__` 是这份库的版本。

## 读和写

```python
data, samplerate = sf.read("in.wav")
sf.write("out.flac", data, samplerate)
```

`read` 返回数组和采样率。`write` 的顺序是路径、数组、采样率。路径已存在时，整份文件换成新内容。

数组只接受 `float64`、`float32`、`int32`、`int16`。列表会先转成数组。默认读出来是 `float64`。

## 形状

```python
mono, sr = sf.read("mono.wav")
print(mono.shape)                    # (16000,)

stereo, sr = sf.read("stereo.wav")
print(stereo.shape)                  # (16000, 2)

mono2, sr = sf.read("mono.wav", always_2d=True)
print(mono2.shape)                   # (16000, 1)
```

单声道默认是一维，长度是帧数。`always_2d=True` 时单声道也是 `(帧数, 1)`。多声道始终是二维：行是帧，列是声道。

写的时候，一维数组是单声道，二维数组的列数是声道数。`(帧数, 1)` 写进去，再读出来又是一维。

声道数对不上抛 `ValueError`。文件是 2 声道，写入形状 `(3, 1)`，信息是 `Expected 2 channels, got 1`。

## 数值范围

浮点的满幅是 -1.0 到 1.0。`int16` 的满幅是 -32768 到 32767。`int32` 的满幅是 -2147483648 到 2147483647。WAV 默认子类型是 `PCM_16`，写入时按这个范围换算。

```python
sf.write("a.wav", [0.0, 0.5, -1.0, 1.5], 16000)
print(sf.read("a.wav")[0])
# [ 0.          0.5        -1.          0.99996948]

print(sf.read("a.wav", dtype="int16")[0])
# [0 16384 -32768 32767]
```

1.0 落到 32767，读回浮点是 0.99996948。-1.0 落到 -32768，读回仍是 -1.0。超出 ±1 的浮点夹到两端。0.5 换成 `int16` 是 16384，换成 `int32` 是 1073741824。

同一组数字，类型不同，写进 PCM 的结果不同：

```python
sf.write("a.wav", np.array([16384], dtype="int16"), 16000)
print(sf.read("a.wav")[0])          # [0.5]

sf.write("a.wav", np.array([16384.0]), 16000)
print(sf.read("a.wav", dtype="int16")[0])   # [32767]
```

`int16` 的 16384 是半幅。浮点的 16384.0 已经远超 1.0，写进去被夹成满幅。

`dtype` 只决定读出来的数组类型，可选 `float64`、`float32`、`int32`、`int16`。

文件子类型是 `FLOAT` 或 `DOUBLE` 时，整数读取按截断：0.5 变成 0，42.6 变成 43。把整数写进这种文件也保持原数，`int32` 的 42 读回来是 42.0。

## 读一段

```python
part, sr = sf.read("a.wav", start=1, stop=3)    # 第 1、2 帧
part, sr = sf.read("a.wav", start=1, frames=2)  # 同样两帧
tail, sr = sf.read("a.wav", start=-2)           # 最后两帧
```

`start` 和 `stop` 跟切片一样：含起点，不含终点，负数从末尾数。`frames` 是帧数。`frames` 和 `stop` 给一个就行。

请求的帧数比剩余的多，又给了 `fill_value`，多出来的位置用这个值填。没给 `fill_value`，就只返回文件里剩下的帧。

## 只看信息

```python
info = sf.info("a.wav")
print(info.samplerate, info.channels, info.frames)
print(info.duration)             # 秒，frames / samplerate
print(info.format, info.subtype) # WAV PCM_16
```

`info` 读文件头，采样点不进内存。短于 1 秒时，`print(info)` 把时长印成多少个 samples。`verbose=True` 再带上字节序、段数，以及 libsndfile 的格式日志。

## SoundFile

整段读完再处理，用上面的函数。要移动位置，或边读边写，打开 `SoundFile`。

```python
with sf.SoundFile("a.wav") as f:     # 默认 mode="r"
    print(f.samplerate, f.channels, f.frames)
    block = f.read(1024)
    print(f.tell())                   # 读完后的帧位置
    f.seek(0)
```

`with` 结束会关闭文件。秒数用 `f.frames / f.samplerate` 算。`duration` 在 `sf.info()` 的结果上。

| mode | 行为 |
| --- | --- |
| `r` | 读。采样率、声道、格式从文件里取 |
| `r+` | 可读可写 |
| `w` | 新建，或清空后写。要给采样率和声道数 |
| `w+` | 同 `w`，写完还能读 |
| `x` | 文件已存在就抛 `OSError` |
| `x+` | 同 `x`，还能读 |

`w` 只能写。对它 `read` 会抛 `LibsndfileError`，信息是 `Read attempted on file currently open for write.` 写完要读，用 `w+` 或 `r+`。

```python
import numpy as np

with sf.SoundFile("out.wav", "w+", 16000, 1, subtype="PCM_16") as f:
    f.write(np.array([0.25, 0.5, 0.75]))
    f.seek(0)
    f.write(np.array([-0.25]))   # 盖住第一帧
    f.truncate(2)                # 只留前两帧，位置停在新的末尾
```

`seek(n)` 从开头数。`seek(0, sf.SEEK_END)` 到末尾，`seek(delta, sf.SEEK_CUR)` 相对当前位置移动。返回值是新的绝对帧位置。`write` 从当前位置写入，位置向前移动同样的帧数；写过原来的末尾，文件变长。`truncate()` 不传参数时，截到当前位置。`flush()` 把缓冲区写到磁盘。

改已有文件里的一段：

```python
with sf.SoundFile("stereo.wav", "r+") as f:
    pos = f.tell()
    block = f.read(1024)
    f.seek(pos)
    f.write(block * 0.5)
```

## 分块

长文件按块读，避免一次进内存。

```python
rms = [
    float(np.sqrt(np.mean(block**2)))
    for block in sf.blocks("long.wav", blocksize=1024, overlap=512)
]
```

`blocksize` 是每块的帧数。`overlap` 是下一块开始前回退的帧数。4 帧的文件、`blocksize=3`、`overlap=1`，得到 `[第 0 到 2 帧]` 和 `[第 2 帧到末尾]`，最后一块不够长就短一些。文件比一块还短，就得到一块，长度等于文件。

生成器没读完就停下来，文件还开着。用完调用生成器的 `close()`。

## 格式和子类型

格式默认看扩展名：`.wav`、`.flac`、`.ogg`、`.mp3`。要指定格式名，传 `format`。

子类型是采样点在文件里的存法。WAV、FLAC 默认 `PCM_16`，OGG 默认 `VORBIS`。

```python
sf.default_subtype("WAV")          # PCM_16
sf.available_subtypes("FLAC")      # PCM_24、PCM_16、PCM_S8
sf.check_format("WAV", "PCM_24")   # True
sf.check_format("FLAC", "VORBIS")  # False
```

16 位 PCM 的语音文件：

```python
sf.write("speech.wav", audio, 16000, subtype="PCM_16")
```

MP3 可以调压缩。`compression_level` 从 0.0 到 1.0，越大压得越狠。`bitrate_mode` 取 `VARIABLE`、`CONSTANT`、`AVERAGE`。

```python
sf.write(
    "a.mp3",
    data,
    16000,
    bitrate_mode="VARIABLE",
    compression_level=0.5,
)
```

有的 libsndfile 版本写 OGG 会得到空文件。写完用 `sf.info(...).frames` 对一下帧数。

没有文件头的 RAW 认不出格式，采样率、声道、子类型都要自己给。x86 上字节序默认 `LITTLE`。

```python
sf.write("a.raw", data, 16000, format="RAW", subtype="FLOAT")
data, sr = sf.read(
    "a.raw",
    samplerate=16000,
    channels=1,
    format="RAW",
    subtype="FLOAT",
)
```

## 内存里的字节

路径、`pathlib.Path`，以及带 `read`、`write`、`seek`、`tell` 的文件对象都可以。

```python
import io

buf = io.BytesIO()
buf.name = "clip.wav"     # 用扩展名决定格式
sf.write(buf, data, 16000, subtype="PCM_16")
wav_bytes = buf.getvalue()

data, sr = sf.read(io.BytesIO(wav_bytes))
```

WAV 带文件头，读的时候不设 `name` 也能认出。写的时候没有扩展名，也没传 `format`，抛 `TypeError`。

写到 `BytesIO` 时，缓冲区里原有的字节留在写入内容后面。全部字节用 `getvalue()` 取。指针停在末尾，再从这个对象 `read()` 之前先 `seek(0)`。

## 错误

参数用错抛 `ValueError` 或 `TypeError`，例如 dtype 不在那四种里，或声道数对不上。

libsndfile 报的错是 `LibsndfileError`，父类是 `SoundFileError`。文件不存在时 `code` 是 2，`error_string` 是库给出的原文。

## 多线程

每个线程用自己的 `SoundFile`。多个线程各自打开同一个文件来读，可以同时进行。同一个对象交给两个线程，或者两个线程写同一个文件，结果会乱，也可能崩溃。
