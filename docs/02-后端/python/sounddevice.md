# sounddevice

sounddevice 通过 PortAudio 播放和录制声音。音频数据是 NumPy 数组。时长已知的短脚本用 `play()`、`rec()`、`playrec()`。时长由外面决定、或者要边录边处理，用 `InputStream`、`OutputStream`、`Stream`。

下面按 sounddevice 0.5 写。

```python
import sounddevice as sd
import numpy as np
```

## 安装

```bash
uv add sounddevice
```

macOS 和 Windows 的对应安装包里带了 PortAudio。Linux 还要系统里有 PortAudio，Debian、Ubuntu 上是 `libportaudio2`。

看本机设备：

```bash
python -m sounddevice
```

macOS 第一次开麦克风，系统会问终端或 IDE 的麦克风权限。拒绝之后再打开输入流，会抛 `PortAudioError`。

## 数组

一帧是一个采样点。采样率是每秒多少帧，16000 就是每秒 16000 个点。

形状是 `(帧数, 声道数)`。单声道也可以是一维 `(帧数,)`。列是声道，行是时间。

```python
mono = np.zeros(16000, dtype=np.float32)          # 1 秒，单声道
stereo = np.zeros((16000, 2), dtype=np.float32)   # 1 秒，双声道
```

默认 `float32`。浮点的满幅是 `-1.0` 和 `1.0`。试听时幅度先用 `0.2` 左右，`1.0` 已经顶满。

| dtype | 谁能用 | 数值范围 |
| --- | --- | --- |
| `float32` | 全部，默认 | `-1.0` 到 `1.0` |
| `float64` | 只有 `play()`、`rec()`、`playrec()` | 同上，进出前转成 `float32` |
| `int16` | 全部 | `-32768` 到 `32767` |
| `int32`、`int8`、`uint8` | 全部 | 对应整数范围。`uint8` 的中点是 `128` |
| `int24` | 只有 `Raw*` 流 | 打包的 24 位，NumPy 没有这个类型 |

流本身不接受 `float64`。语音接口常见的 16 位 PCM，录的时候仍用默认 `float32`，写文件时再转，见后面「和 wav 文件」。

采样率要和数据一致。16000 的数组用 48000 去放，声音会变快，音调跟着升高。

## 播放

```python
fs = 44100
t = np.linspace(0, 1, fs, endpoint=False)
tone = (0.2 * np.sin(2 * np.pi * 440 * t)).astype(np.float32)

sd.play(tone, fs)
sd.wait()
```

`play()` 立刻返回，声音在后台放。`wait()` 等到放完。`blocking=True` 是在同一次调用里等到放完：

```python
sd.play(tone, fs, blocking=True)
```

`stop()` 停掉当前这次 `play()`、`rec()` 或 `playrec()`。自己创建的 `InputStream` 不受它影响，那个流用自己的 `stop()` 和 `close()`。

这三套函数共用一条流。再调一次会先停掉上一次。两段声音要叠在一起放，在同一个 `OutputStream` 的回调里把样本相加后再写入 `outdata`。

`loop=True` 循环播放，用 `stop()` 停。

一维数组当单声道。二维数组的列数就是声道数，这个数从数据里读，不用再传 `channels`。

`mapping` 指定放到设备的哪几个声道，编号从 1 开始：

```python
sd.play(tone, fs, mapping=[2])   # 单声道送到第 2 路输出
```

## 录音

时长已知时用 `rec()`。帧数是 `秒数 * 采样率`：

```python
fs = 16000
seconds = 3
audio = sd.rec(int(seconds * fs), samplerate=fs, channels=1, dtype="float32")
sd.wait()
print(audio.shape, audio.dtype)   # (48000, 1) float32
```

`rec()` 也是立刻返回。返回的数组还在往里写，`wait()` 之后才是完整录音。提前拿去保存，后半段还是 0。

`channels` 不传时，用这块设备支持的最大输入声道数。麦克风录音写成 `channels=1`。

已经分配好的数组用 `out` 接住。给了 `out`，`frames`、`channels`、`dtype` 都按这块数组来：

```python
buf = np.empty((fs * 3, 1), dtype=np.float32)
sd.rec(out=buf, samplerate=fs)
sd.wait()
```

`mapping` 选择录设备的哪几路，编号同样从 1 开始。给了 `mapping`，`channels` 就被忽略。

## 边放边录

```python
recorded = sd.playrec(tone, fs, channels=1)
sd.wait()
```

播放的声道数看 `tone` 的列数。录音的声道数用 `channels` 传。两边帧数必须一样，否则抛 `ValueError`。

录音的 `dtype` 不传时，跟 `tone.dtype` 走，不看 `default.dtype`。

## 设备

```python
print(sd.query_devices())
```

每一行是一块设备。行首的标记：

- `>`：默认输入
- `<`：默认输出
- `*`：同一块设备同时是默认输入和默认输出

```python
sd.query_devices(kind="input")     # 默认输入那一块，返回一个 dict
sd.query_devices(1)                # 下标为 1 的那一块
```

字典里常用的键：`name`、`index`、`max_input_channels`、`max_output_channels`、`default_samplerate`。`default_samplerate` 是没指定采样率时用的数。

指定设备可以写下标，也可以写名字里的一段，不区分大小写，按顺序匹配：

```python
sd.default.device = 1
sd.default.device = 0, 1                     # 输入 0，输出 1
sd.play(tone, fs, device="MacBook Speakers")
```

`default.device` 是一对。只赋一个数，输入和输出都改成这个数。

一组参数设备是否吃得下，用检查函数。吃不下就抛 `PortAudioError`：

```python
sd.check_input_settings(device=0, channels=1, samplerate=16000, dtype="float32")
sd.check_output_settings(samplerate=44100, channels=2)
```

同一块设备上，可移植的写法是同时只开一条流。有的宿主允许多条，有的直接失败。

## 默认值

同一段脚本里采样率、声道数反复用，写到 `default` 上，后面的调用可以省参数：

```python
sd.default.samplerate = 16000
sd.default.channels = 1
sd.default.dtype = "float32"
audio = sd.rec(16000 * 3)
sd.wait()
```

`device`、`channels`、`dtype`、`latency` 都是一对，前一个是输入，后一个是输出。赋一个值就两边一起改。赋 `None` 回到初始值。全部恢复用 `sd.default.reset()`。

`latency` 默认是 `'high'`，缓冲大一些，不容易爆音，交互时会觉得慢。实时对讲用 `'low'`，或者给一个秒数，例如 `0.1`。打开流之后，实际延迟在 `stream.latency` 上，单位是秒，和请求值常常不一样。

`blocksize` 默认 `0`，每次回调多少帧由设备和延迟决定，帧数可能变。算法要求固定长度时才设成非 0，例如 `1024`。

## 回调录音

时长由按键、回车或别的事件决定时，用 `InputStream`。回调在实时线程里被反复调用，每次拿到一小块。

```python
import queue

fs = 16000
q = queue.Queue()

def callback(indata, frames, time, status):
    if status:
        print(status)
    q.put(indata.copy())

with sd.InputStream(samplerate=fs, channels=1, callback=callback):
    input("录音中，回车停止")

blocks = []
while not q.empty():
    blocks.append(q.get())
audio = np.concatenate(blocks, axis=0)
```

`with` 进入时 `start()`，离开时 `stop()` 再 `close()`。不用 `with` 就自己写：

```python
stream = sd.InputStream(samplerate=fs, channels=1, callback=callback)
stream.start()
try:
    input("录音中，回车停止")
finally:
    stream.stop()
    stream.close()
```

`indata` 的形状是 `(frames, channels)`，它是 PortAudio 缓冲区上的视图，下一次回调会覆盖这块内存。要留下这一块，用 `indata.copy()`。

回调里做复制，再放进队列。识别、写文件、网络请求放在主线程，从队列里取。回调里 `sleep`、抢锁、写盘，缓冲区会溢出，`status` 变成真。

`InputStream` 的回调签名是 `(indata, frames, time, status)`，没有 `outdata`。

回调里抛普通异常之后，这条流不再调用回调，回溯打到 stderr，主线程收不到这个异常。主线程看起来还在等，录音其实已经停了。要主动结束，抛 `sd.CallbackStop`（已生成的缓冲放完再停）或 `sd.CallbackAbort`（立刻丢掉）。

`finished_callback` 在流停稳之后调用，没有参数。输出流要等已经生成的缓冲放完才调用。

## 回调播放

```python
def callback(outdata, frames, time, status):
    if status:
        print(status)
    outdata.fill(0)

with sd.OutputStream(samplerate=fs, channels=1, callback=callback):
    sd.sleep(1000)
```

`outdata` 进来时是未初始化的。每次都要把整个缓冲区填满，没有声音就 `outdata.fill(0)`。

写入用切片：

```python
outdata[:] = chunk          # chunk 的形状要和 outdata 一样
outdata[:, 0] = mono_chunk  # 只填第 0 列
```

`outdata = chunk` 只是把函数里的局部名字指到别的对象，扬声器仍是原来的缓冲区。

`frames` 就是 `len(outdata)`。`blocksize` 为 0 时，这个长度每次可能不同，按它切数据。

## 直通

输入输出同时打开用 `Stream`。回调多一个 `outdata`：

```python
def callback(indata, outdata, frames, time, status):
    if status:
        print(status)
    outdata[:] = indata

with sd.Stream(samplerate=fs, channels=1, callback=callback):
    sd.sleep(3000)
```

麦克风靠近喇叭会啸叫。`channels`、`dtype`、`device`、`latency` 可以各传一个值，两边共用；也可以传一对，前一个输入，后一个输出。两边采样率必须相同。

## 阻塞读写

不传 `callback`，流就是阻塞模式，自己 `read()`、`write()`。`read()` 凑够帧数才返回。

```python
with sd.InputStream(samplerate=fs, channels=1) as stream:
    data, overflowed = stream.read(1600)   # 16000 Hz 下约 0.1 秒
    print(data.shape, overflowed)          # (1600, 1) False
```

```python
with sd.OutputStream(samplerate=fs, channels=1, dtype="float32") as stream:
    underflowed = stream.write(data)
```

`write()` 要求：一维或二维、声道数和流一致、`dtype` 和流一致、C 连续。单声道一维数组可以。对不上就抛 `TypeError` 或 `ValueError`。

`overflowed` 为真，说明两次读取之间输入被丢掉了。`underflowed` 为真，说明输出来不及，中间被补过数据。

`read_available`、`write_available` 是当前不用等就能读或写的帧数。

## 和 wav 文件

文件读写用 soundfile。采样率要和数组一起带走，sounddevice 的数组里没有这个数。

```python
import soundfile as sf

data, samplerate = sf.read("speech.wav", dtype="float32")
sd.play(data, samplerate)
sd.wait()

sf.write("out.wav", audio, 16000, subtype="PCM_16")
```

`sf.read` 的形状和 sounddevice 一致：`(帧数, 声道数)`，单声道默认是一维。

语音识别常用 16000 Hz、单声道、16 位 PCM。`InputStream` 默认拿到 `float32`，`subtype="PCM_16"` 时由 soundfile 转成 16 位再落盘。

## 状态

`status` 为真，表示这一块发生了溢出或欠载。常见的两个：

- `input_overflow`：输入来不及取走，丢了数据。
- `output_underflow`：输出来不及填上，中间被插入了一段空隙。

处理办法是加大 `latency` 或 `blocksize`，并且让回调尽快返回。

`play()`、`rec()`、`playrec()` 期间的状态，`wait()` 有溢出或欠载时会返回一个 `CallbackFlags`，否则返回 `None`。也可以过后看 `sd.get_status()`。`sd.get_stream()` 拿到这三套函数当前用的那条流。还没调用过就去取，抛 `RuntimeError`。

设备或参数不被接受时抛 `PortAudioError`。字符串里带 PortAudio 的错误码，有宿主错误时还会带上宿主 API 的说明。

## 容易踩的地方

`play()` 返回后进程就可以退出。后面没有 `wait()`，声音会被掐掉。

`rec()` 返回的数组在 `wait()` 之前还在写。保存、转码、送去识别，都放在 `wait()` 之后。

`sd.stop()` 只停 `play()`、`rec()`、`playrec()`。`InputStream` 要用流自己的 `stop()` 和 `close()`，或者放进 `with`。

`channels` 省略时按设备的最大声道数开。立体声麦开出来是两列，和后面按单声道处理的代码对不上。录音写明 `channels=1`。

回调里的异常到不了主线程。队列一直空、或者 `status` 印出 overflow，先看回调是不是已经停了。

`write()` 和回调里的 `outdata` 都要按 `(帧数, 声道数)` 填。有的库用 `(声道数, 帧数)`，接过来先转置，再保证 C 连续：`np.ascontiguousarray(data.T)`。
