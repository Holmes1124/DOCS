# Native-js桥

```ts
class JSBridge {
  constructor() {
    this.callbackId = 0;
    this.callbacks = new Map();
    this._initGlobalReceiver();
  }

  // 供原生调用的统一入口
  _initGlobalReceiver() {
    window.__JSBridgeReceive__ = (response) => {
      const { callbackId, code, data, msg } =
        typeof response === "string" ? JSON.parse(response) : response;
      const handler = this.callbacks.get(callbackId);
      if (!handler) return;
      this.callbacks.delete(callbackId);

      if (code === 0) {
        handler.resolve(data);
      } else {
        handler.reject({ code, msg });
      }
    };
  }

  call(method, params = {}, timeout = 10000) {
    const id = `cb_${++this.callbackId}_${Date.now()}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.callbacks.delete(id);
        reject({ code: -1, msg: `调用 ${method} 超时` });
      }, timeout);

      this.callbacks.set(id, {
        resolve: (data) => {
          clearTimeout(timer);
          resolve(data);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });

      this._postToNative({ method, params, callbackId: id });
    });
  }

  _postToNative(payload) {
    const message = JSON.stringify(payload);
    // 1. iOS WKWebView
    if (window.webkit?.messageHandlers?.NativeBridge) {
      window.webkit.messageHandlers.NativeBridge.postMessage(message);
      return;
    }
    // 2. Android 注入对象
    if (window.AndroidBridge?.postMessage) {
      window.AndroidBridge.postMessage(message);
      return;
    }
    // 3. 兜底：不在 App 内或未注入
    throw new Error("当前环境不支持 JSBridge");
  }
}

export const bridge = new JSBridge();
```
