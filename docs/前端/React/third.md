# 三方常用库

# ｜react Intl 国际化

```tsx
// src/locales/zh-CN.ts
export default { "app.title": "用户管理" };

import { IntlProvider } from "react-intl";
import App from "./App";
import zhCN from "./locales/zh-CN";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <IntlProvider locale="zh-CN" defaultLocale="zh-CN" messages={zhCN}>
    <App />
  </IntlProvider>,
);

// APP
import {
  FormattedMessage,
  useIntl,
  FormattedDate, // 日期
  FormattedNumber, // 数字
  FormattedRelativeTime, // 时间
} from "react-intl";

export default function UserPanel() {
  const intl = useIntl();
  return <p>{intl.formatMessage({ id: "app.title" })}</p>;
}
```

# ｜react表单库

1. ant design form
2. Formik
3. react-hook-form
