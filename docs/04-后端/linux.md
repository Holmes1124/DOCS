# Linux

Linux 是服务器上的默认操作系统。日常操作靠终端敲命令，配置写在文本文件里，重复劳动交给 Shell 脚本。

90% 的命令跨发行版通用。先看三张表：它和图形界面系统差在哪，Debian / Red Hat 两大发行家族用哪套包管理，以及常用 Shell 写脚本时差在哪。

## 1. Linux 和 GUI 系统

GUI 系统指 Windows、macOS 这类以图形界面为主的系统：点图标、开窗口、用鼠标完成操作。Linux 服务器默认没有桌面，一切通过终端和文件完成。

| 项目 | GUI 系统 | Linux 服务器 |
| --- | --- | --- |
| 操作入口 | 桌面、窗口、鼠标 | 终端和 Shell 命令 |
| 远程管理 | 远程桌面 | SSH |
| 软件安装 | 向导、商店 | `apt` / `dnf` |
| 配置方式 | 图形设置面板 | `/etc` 文本文件 |
| 自动化 | 另配脚本或工具 | Shell 可串命令、写定时任务 |
| 资源占用 | 桌面占用 CPU / 内存 | 资源几乎全给应用 |
| 磁盘 | `C:` `D:` 盘符 | 从 `/` 往下挂 |
| 路径 | `C:\Users\alice\docs` | `/home/alice/docs` |
| 权限 | 图形界面勾选 | `chmod` / `chown` |
| 服务 | 任务管理器 | `systemctl` |
| 日志 | 事件查看器 | `/var/log`、`journalctl` |
| 报错 | 弹窗 | 打到终端，方便脚本处理 |
| 适合 | 办公、设计、桌面开发 | 服务器、容器、云主机 |

Linux 也能装桌面，例如 Ubuntu Desktop、Fedora Workstation。服务器几乎都用无界面版本：更省资源，也更适合 SSH 和脚本。

三句话够用：

- 改配置去 `/etc`，看日志去 `/var/log`，用户文件在 `/home`。
- 不确定就先 `ls` / `--help`，再执行会改系统的命令。
- 删文件用 `rm`，不可恢复，尤其不要随手 `rm -rf`。

## 2. 两大发行家族

发行版 = Linux 内核 + 用户态软件包。装软件时先确认自己属于哪一家，包管理器就定了。

| 项目 | Debian 系 | Red Hat 系 |
| --- | --- | --- |
| 软件包格式 | `.deb` | `.rpm` |
| 日常装软件 | `apt` | `dnf`（旧版 `yum`） |
| 底层工具 | `dpkg` | `rpm` |
| 代表发行版 | Debian、Ubuntu、Linux Mint | RHEL、Rocky、Alma、CentOS Stream、Fedora |
| 系统日志 | `/var/log/syslog` | `/var/log/messages` |
| 防火墙 | `ufw` | `firewalld` |

同一件事，两套命令对照：

| 操作 | Debian / Ubuntu | RHEL / Rocky / Alma |
| --- | --- | --- |
| 刷新软件源 | `sudo apt update` | `sudo dnf makecache` |
| 安装 | `sudo apt install nginx` | `sudo dnf install nginx` |
| 卸载（留配置） | `sudo apt remove nginx` | `sudo dnf remove nginx` |
| 升级已装软件 | `sudo apt upgrade` | `sudo dnf update` |
| 搜索 | `apt search nginx` | `dnf search nginx` |
| 列出已安装 | `apt list --installed` | `dnf list installed` |
| 装本地包 | `sudo dpkg -i pkg.deb` | `sudo rpm -ivh pkg.rpm` |
| 静态 IP | Netplan：`/etc/netplan/*.yaml` | NetworkManager / `nmcli` |

另外两家也常见，学基础命令时可以后看：

| 发行版 | 包管理 | 为什么会被提到 |
| --- | --- | --- |
| Alpine | `apk` | 容器基础镜像，体积小 |
| Arch | `pacman` | 滚动更新，高度自定义 |

选型建议：初学用 **Ubuntu Server LTS**。企业要跟 RHEL 兼容时用 **Rocky / Alma**。包管理器不同，文件、权限、进程、SSH 这些命令基本一样。

查自己是哪一家：

```bash
cat /etc/os-release
```

## 3. Shell：终端里真正干活的程序

**Terminal** 是窗口，**Shell** 是解释命令的程序。你敲 `ls`，Shell 去找并执行它。

```bash
echo $SHELL       # 当前用户的默认登录 Shell
ps -p $$          # 此刻正在跑的 Shell 进程
cat /etc/shells   # 系统允许使用的 Shell 列表
```

### 常见 Shell 对比

| Shell | 位置 | 特点 | 写脚本 |
| --- | --- | --- | --- |
| `sh` | `/bin/sh` | POSIX 标准；Ubuntu 上实际常是 `dash` | 要跨机器移植时用它，语法最保守 |
| `bash` | `/bin/bash` | Linux 服务器默认，资料最多 | **首选**，数组、`[[ ]]`、进程替换都有 |
| `zsh` | `/bin/zsh` | macOS 默认，补全和主题强 | 交互很好；脚本语法接近 bash，仍建议服务器脚本写 bash |
| `dash` | `/bin/dash` | Debian / Ubuntu 的 `/bin/sh` 实现，启动快 | 没有 bash 扩展，`source`、数组会踩坑 |
| `fish` | `/usr/bin/fish` | 语法友好、高亮好 | 适合交互；脚本语法与 bash 不同 |
| `ksh` | 视发行版 | 老 Unix 脚本还在用 | 新项目直接用 bash |

### 同一段逻辑，三种写法

判断文件是否存在，并循环打印：

**POSIX `sh`（移植性最好）**

```sh
#!/bin/sh
if [ -f "$1" ]; then
  echo "found: $1"
fi
for f in *.log; do
  echo "$f"
done
```

**bash（Linux 服务器常用）**

```bash
#!/bin/bash
if [[ -f "$1" ]]; then
  echo "found: $1"
fi
files=(*.log)
for f in "${files[@]}"; do
  echo "$f"
done
```

**zsh（交互常用，脚本少写）**

```zsh
#!/bin/zsh
if [[ -f "$1" ]]; then
  echo "found: $1"
fi
for f in *.log(N); do   # N：没有匹配文件时不报错
  echo "$f"
done
```

### 脚本语法差异

| 差异 | `sh` / `dash` | `bash` | `zsh` |
| --- | --- | --- | --- |
| 脚本第一行 | `#!/bin/sh` | `#!/bin/bash` | `#!/bin/zsh` |
| 条件判断 | `[ ]` | `[ ]` 或 `[[ ]]` | 同 bash |
| 数组 | 没有 | `arr=(a b)`，下标从 0 | 有，下标从 1 |
| 函数 | `name() { ...; }` | 同 sh，也可用 `function` | 同 bash |
| 加载配置 | `. file` | `.` 或 `source` | 同 bash |
| 和 bash 兼容 | 子集，扩展语法会失败 | 基准 | 大体兼容 |

`fish` 的条件和循环写法与上面三家都不同，服务器脚本继续用 bash。

写服务器脚本的约定：

- 第一行写 `#!/bin/bash`，用 `bash script.sh` 执行。
- Ubuntu 上 `/bin/sh` 是 dash，bash 数组写进 `#!/bin/sh` 脚本会失败。
- 变量一律加引号：`"$name"`、`"$1"`，避免空格把一个参数拆成多个。

## 4. 命令行怎么用

结构：

```bash
命令   [选项]   [参数]
ls      -l       /etc
```

- 短选项可合并：`ls -alh`
- 长选项用双横线：`ls --all`

查帮助：

```bash
man ls            # 完整手册，按 q 退出
ls --help         # 简要说明
help cd           # Shell 内建命令
```

路径：

| 符号 | 含义 |
| --- | --- |
| `/` | 根目录 |
| `.` | 当前目录 |
| `..` | 上一级 |
| `~` | 当前用户家目录 |
| `-` | 上一次所在目录 |

```bash
pwd               # 当前目录
cd /var/log       # 绝对路径：从 / 开始
cd ../..          # 相对路径：从当前目录走
cd ~              # 回家
cd -              # 回到上一个目录
```

高频快捷键：

| 按键 | 作用 |
| --- | --- |
| `Tab` | 补全命令或路径，养成习惯 |
| `Ctrl + C` | 终止当前命令 |
| `Ctrl + L` | 清屏 |
| `↑` / `↓` | 翻历史命令 |
| `Ctrl + R` | 反向搜索历史 |
| `Ctrl + A` / `Ctrl + E` | 行首 / 行尾 |

## 5. 目录：从 `/` 往下记

```
/                 根
├── etc           配置，改服务先来这里
├── var           会变的数据：日志、缓存、数据库
│   └── log       系统与应用日志
├── home          普通用户家目录
├── root          root 的家目录
├── usr           用户程序、库、文档
├── opt           第三方大型软件
├── tmp           临时文件，重启可能清空
├── proc / sys    内核与进程的虚拟文件，不占磁盘
├── dev           设备文件，如 /dev/sda、/dev/null
└── bin / sbin    基本命令；新系统多软链到 /usr/bin、/usr/sbin
```

## 6. 文件和目录

```bash
ls -lah                 # 含隐藏文件，权限、大小一目了然
mkdir -p a/b/c          # 递归建目录
touch a.txt             # 建空文件
cp a.txt b.txt          # 复制文件
cp -r src/ dst/         # 复制目录
mv old.txt new.txt      # 移动或改名
rm a.txt                # 删除文件，没有回收站
rm -r dir               # 删除目录
ln -s /path/to/real link  # 软链接，类似快捷方式
```

找文件、看占用：

```bash
find . -name "*.log"
find /var -size +100M
du -sh dir/             # 目录总共多大
df -h                   # 各分区还剩多少
```

> `rm -rf` 不可逆。变量为空时 `rm -rf $DIR/` 会变成 `rm -rf /`。先 `ls` 确认路径，再删。

## 7. 看文件、改文件

```bash
cat file                # 短文件一次看完
less file               # 大文件分页，推荐
head -n 20 file
tail -n 50 file
tail -f app.log         # 跟踪新日志，Ctrl+C 退出
wc -l file              # 行数
```

`less` 里：`空格` 下一页，`/` 搜索，`n` 下一个，`q` 退出。

新手改配置用 `nano`：`Ctrl+O` 保存，`Ctrl+X` 退出。

服务器上更常见 `vim`。它分模式，这是初学最容易卡住的地方：

| 模式 | 怎么进入 | 干什么 |
| --- | --- | --- |
| 普通 | 打开即在此，或按 `Esc` | 移动、删除、复制 |
| 插入 | `i` / `a` / `o` | 输入文字 |
| 命令 | 普通模式下按 `:` | 保存、退出、替换 |

```
i        开始输入
Esc      回到普通模式
:w       保存
:q       退出
:wq      保存并退出
:q!      不保存强制退出
dd       删当前行
u        撤销
```

## 8. 通配符、重定向、管道

通配符由 Shell 展开，再交给命令：

| 符号 | 含义 | 示例 |
| --- | --- | --- |
| `*` | 任意长度任意字符 | `*.log` |
| `?` | 恰好一个字符 | `file?.txt` |
| `[abc]` / `[0-9]` | 集合或范围 | `file[123].txt` |

重定向把输入输出接到文件：

```bash
ls > out.txt            # 覆盖写入标准输出
ls >> out.txt           # 追加
cmd 2> err.txt          # 只保存错误
cmd > all.txt 2>&1      # 正常输出和错误都写入
cmd 2>/dev/null         # 丢掉错误
cmd < in.txt            # 从文件读入
```

管道 `|` 把上一条命令的输出，交给下一条当输入：

```bash
ps aux | grep nginx | grep -v grep
find . -name "*.log" | wc -l
```

三个常和管道一起用的命令：

- `sort` 排序，`uniq -c` 去重并计数（先 `sort`）
- `cut -d: -f1` 按分隔符取列
- `xargs` 把上一行结果变成下一条命令的参数：`find . -name "*.log" -print0 | xargs -0 rm`

## 9. grep / sed / awk

分工：`grep` 找行，`sed` 改行，`awk` 按列算。

```bash
# grep
grep -n "error" app.log
grep -i "error" app.log          # 忽略大小写
grep -r "TODO" ./src
grep -v "debug" app.log          # 排除
grep -E "cat|dog" file           # 或

# sed：默认只打印结果，-i 才改文件
sed -n '5p' file
sed 's/foo/bar/g' file
sed -i.bak 's/foo/bar/g' file    # 原地改并留备份

# awk：默认按空白分列，$1 第一列，$0 整行，NR 行号，NF 列数
awk -F: '{print $1, $7}' /etc/passwd
awk -F: '$3 >= 1000 {print $1}' /etc/passwd
awk '{sum += $2} END {print sum}' data.txt
```

## 10. 用户和权限

```bash
whoami
id
sudo apt update                  # 当前这条命令用 root 身份执行
sudo -i                          # 进入 root 登录环境
```

用户相关文件：`/etc/passwd` 账户，`/etc/shadow` 密码哈希，`/etc/group` 组。

```bash
sudo useradd -m -s /bin/bash alice
sudo passwd alice
sudo usermod -aG sudo,docker alice   # -a 表示追加，漏了会覆盖原有组
sudo userdel -r alice
```

改 `/etc/sudoers` 必须用 `sudo visudo`，它会检查语法，避免把自己锁在门外。

`ls -l` 第一列是权限：

```
-rwxr-xr--  1 alice developers  1024 Jun  1 10:00 script.sh
 │└─┬─┘└─┬─┘└─┬─┘
 │  │    │    └─ 其他人
 │  │    └────── 属组
 │  └─────────── 属主
 └────────────── - 普通文件，d 目录，l 链接
```

`r=4` `w=2` `x=1`，所以 `rwxr-xr--` = `754`。

```bash
chmod 755 script.sh
chmod u+x script.sh
chown alice:developers script.sh
chown -R www-data /var/www
```

目录要能 `cd` 进去，需要 `x`；要列出内容，需要 `r`。

## 11. 进程

```bash
ps aux                  # 进程快照
top                     # 实时，q 退出；htop 更直观
pgrep -f nginx          # 按名字找 PID
kill 1234               # 请求进程自己退出（SIGTERM）
kill -9 1234            # 强制结束，最后手段
```

前后台：

```bash
./long_job.sh &                   # 后台跑
jobs                              # 当前终端的后台任务
fg %1                             # 调回前台
Ctrl + Z                          # 挂起
nohup ./app.sh > app.log 2>&1 &   # 关掉终端也继续跑
```

`ps` 里状态 `Z` 是僵尸进程：子进程已退出，父进程没回收。杀僵尸本身没用，要处理它的父进程。

## 12. 用 systemd 管服务

现代发行版用 `systemctl` 管服务：

```bash
systemctl status nginx
sudo systemctl start nginx
sudo systemctl stop nginx
sudo systemctl restart nginx      # 先停再启，会短暂中断
sudo systemctl reload nginx       # 能热加载时优先用
sudo systemctl enable --now nginx # 开机自启并立刻启动
journalctl -u nginx -f            # 跟这个服务的日志
```

把自研程序注册成服务，新建 `/etc/systemd/system/myapp.service`：

```ini
[Unit]
Description=My Application
After=network.target

[Service]
User=www-data
WorkingDirectory=/opt/myapp
ExecStart=/opt/myapp/server
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload      # 改完 unit 文件必须执行
sudo systemctl enable --now myapp
```

## 13. 磁盘和挂载

```bash
lsblk                             # 磁盘和分区树
sudo fdisk -l
sudo mkfs.ext4 /dev/vdb1          # Debian 系常用 ext4
sudo mkfs.xfs /dev/vdb2           # RHEL 系默认常见 xfs
sudo mkdir -p /mnt/data
sudo mount /dev/vdb1 /mnt/data
sudo umount /mnt/data
```

开机自动挂载写在 `/etc/fstab`，用 UUID 更稳：

```bash
sudo blkid /dev/vdb1
# UUID=xxxx  /mnt/data  ext4  defaults  0  2
sudo mount -a                     # 先测试，通过再重启
```

`fstab` 写错可能导致系统起不来。改之前先备份。

## 14. 网络

查网卡、路由、端口用 `ip` 和 `ss`。

```bash
ip -br addr                       # 网卡和 IP
ip route                          # 默认网关
ss -tlnp                          # 谁在听哪个端口
ping -c 4 8.8.8.8
dig +short example.com
curl -I https://example.com       # 只看响应头
curl -s https://api.example.com/data
```

Ubuntu 静态 IP 改 `/etc/netplan/` 下的 yaml，然后 `sudo netplan apply`。

防火墙只放行必要端口：

```bash
# Ubuntu
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw enable
sudo ufw status

# RHEL 系
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --reload
```

## 15. SSH 和传文件

SSH 是远程登录 Linux 的标准方式，默认端口 22。

```bash
ssh user@192.168.1.100
ssh -p 2222 user@host # -p 指端口，腾讯云服务器用的是默认 22 端口
ssh-keygen -t ed25519
ssh-copy-id user@host             # 之后可用密钥登录

ssh -i ~/.ssh/node-learn-deploy root@106.52.218.100 # 密钥登陆
```

把常用机器写进 `~/.ssh/config`，之后直接 `ssh prod`：

```
Host prod
    HostName 1.2.3.4
    User deploy
    Port 22
    IdentityFile ~/.ssh/id_ed25519
```

传文件：

```bash
scp file.txt user@host:/remote/path/
scp user@host:/remote/file ./
rsync -avz src/ user@host:dst/    # 增量同步，大目录优先用它
```

隧道和跳板：

```bash
ssh -L 8080:localhost:80 user@server    # 本机 8080 转到服务器 80
ssh -J user@bastion user@internal       # 经跳板进内网
```

## 16. 定时任务

```bash
crontab -l
crontab -e
```

五个时间字段：`分 时 日 月 周`。

```
* * * * *        每分钟
0 2 * * *        每天 02:00
*/15 * * * *     每 15 分钟
0 9 * * 1-5      工作日 09:00
@reboot          开机执行一次
```

```bash
30 3 * * * /usr/bin/rsync -a /data /backup/
```

cron 的 `PATH` 很短，脚本里的命令和文件都写绝对路径。系统级任务放 `/etc/crontab` 或 `/etc/cron.d/`。

## 17. 打包压缩

```bash
tar -czvf archive.tar.gz dir/         # 打包并用 gzip
tar -xzvf archive.tar.gz -C /target   # 解到指定目录
tar -tzvf archive.tar.gz              # 只看内容
zip -r site.zip public/
unzip site.zip
```

记忆：`c` 创建，`x` 解开，`t` 列表，`z` gzip，`j` bzip2，`J` xz，`f` 后面跟文件名。

## 18. 日志

```bash
tail -f /var/log/syslog               # Ubuntu
tail -f /var/log/messages             # RHEL 系
journalctl -u nginx -n 50 --no-pager
journalctl -u nginx --since "1 hour ago"
journalctl -p err
sudo journalctl --vacuum-time=7d      # 清掉 7 天前的日志
```

服务起不来时的固定顺序：`systemctl status xxx`，再 `journalctl -u xxx -n 50`。

## 19. 看机器忙不忙

```bash
uptime                  # 1 / 5 / 15 分钟负载
free -h                 # 内存
df -h                   # 磁盘
top
```

`load average` 大致是「正在跑 + 在等 CPU」的任务数。N 核机器，负载长期接近 N 才算打满。持续远高于核数，再看是 CPU 还是磁盘：`iostat`、`vmstat 1` 里的 `wa` 升高，多半是 IO 在等。

三组常用排查：

```bash
uptime && top                         # 机器卡：谁在吃 CPU
df -h && du -xh --max-depth=1 / 2>/dev/null | sort -rh | head
free -h && dmesg | grep -i "out of memory"
```

## 20. 环境变量和启动文件

```bash
echo $PATH
export PATH="$PATH:/opt/tool/bin"
unset MY_VAR
```

| 文件 | 何时读取 |
| --- | --- |
| `~/.bashrc` | 每次打开终端。别名、函数放这里 |
| `~/.bash_profile` / `~/.profile` | 登录时读一次，例如 SSH 登录 |
| `/etc/profile`、`/etc/bash.bashrc` | 所有用户 |

```bash
alias ll='ls -alF'
source ~/.bashrc          # 改完立刻生效
```

## 21. 写一个能跑的 bash 脚本

```bash
#!/bin/bash
set -euo pipefail         # 出错就停；未定义变量报错；管道失败也算失败

BACKUP_DIR="/backup"
SRC="/var/www"
DATE=$(date +%F)

if [ ! -d "$BACKUP_DIR" ]; then
    mkdir -p "$BACKUP_DIR"
fi

tar -czf "$BACKUP_DIR/www-$DATE.tar.gz" "$SRC"
echo "备份完成：$BACKUP_DIR/www-$DATE.tar.gz"
```

语法里最容易错的三点：

```bash
name="Linux"              # 等号两边不能有空格
echo "$name"              # 引用加引号

if [ "$count" -gt 10 ]; then
    echo "大于 10"
fi
# 数字：-eq -ne -gt -lt
# 文件：-f 是文件，-d 是目录，-e 存在

for f in *.log; do
    echo "$f"
done

greet() {
    echo "Hi, $1"         # $1 第一个参数，$0 脚本名，$# 参数个数
}
greet "Alice"
```

执行：

```bash
chmod +x script.sh
./script.sh arg1
bash script.sh            # 不设执行权限也可以这样跑
```

## 22. 上线前的安全底线

```bash
sudo apt update && sudo apt upgrade -y     # RHEL 系换成 dnf update
sudo adduser deploy && sudo usermod -aG sudo deploy
```

SSH 配置 `/etc/ssh/sshd_config` 里建议：

```
PermitRootLogin no
PasswordAuthentication no
PubkeyAuthentication yes
```

然后 `sudo systemctl restart sshd`（有的系统服务名是 `ssh`）。确认自己还能用密钥登上去，再关掉当前会话。

再开防火墙，只放行 `22`、`80`、`443` 这类必要端口。能装的话加上 `fail2ban`，挡 SSH 暴力尝试。

日常原则：用普通用户 + `sudo`，密钥优于密码，及时更新，重要数据做备份。

## 23. 出问题先看这张表

| 现象 | 先做什么 |
| --- | --- |
| `command not found` | `which cmd`，检查 `$PATH`，确认已安装 |
| 权限不够 | `ls -l` 看属主和权限，必要时 `sudo` |
| 端口被占用 | `ss -tlnp` 找到进程 |
| 删了文件磁盘空间没回来 | 进程还握着已删文件：`lsof \| grep deleted`，重启对应服务 |
| 服务起不来 | `systemctl status` + `journalctl -u 服务名 -n 50` |
| SSH 连不上 | 服务器上看 22 端口是否在听、防火墙是否放行，本机 `ssh -v` |
| CPU 打满 | `top` 找进程 |
| 内存不够 | `free -h`，`dmesg` 里搜 `oom` |
| 网站 502 | 先查后端进程在不在、端口对不对，再看 Nginx 的 `proxy_pass` |
| crontab 不跑 | 手动执行脚本是否成功；路径是否绝对；看 syslog 里的 cron 记录 |

排障顺序：先判断是网络、进程、资源、配置还是权限，再用对应命令缩小范围，最后用日志确认原因。

## 24. 命令速查

```bash
# 文件
pwd ls cd mkdir touch cp mv rm find ln du df

# 文本
cat less head tail grep sed awk wc sort uniq

# 权限与用户
chmod chown sudo id useradd passwd

# 进程与服务
ps top kill systemctl journalctl

# 网络与远程
ip ss ping dig curl wget ssh scp rsync

# 打包
tar zip unzip
```
