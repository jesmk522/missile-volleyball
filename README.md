# 飛彈排球 Missile Volleyball

烏克蘭 vs 俄羅斯主題的皮卡丘排球致敬作。Q 版澤倫斯基 vs 普丁、排球是卡通飛彈、
背景輪播 5 個城市（基輔／莫斯科／哈爾科夫／敖德薩／利沃夫，每得一分換一城）。
單檔 Canvas、零圖片素材、WebAudio 合成音效。

## 單機版（vs 電腦 / 雙人同機）

直接雙擊開 `index.html`，或丟到任何靜態空間（GitHub Pages、python http.server 都行）。

- `[1]` 單人 vs CPU 普丁
- `[2]` 雙人同機對戰

## 線上對戰版（遠端連線）

需要 Node.js（>=16）：

```bash
cd missile-volleyball
npm install        # 第一次需要，裝 ws
node server.js     # 預設 port 8843，PORT=9000 node server.js 可改
```

兩位玩家都打開 server 網址 → 標題按 `[3] 線上對戰`：

1. 房主按 `C` 創建房間，拿到 **4 碼房號**（房主操控澤倫斯基）
2. 朋友按 `J` 輸入房號加入（操控普丁）
3. 自動開局。線上模式兩邊都可用 WASD 或方向鍵

### 朋友要怎麼連到你的 server？

| 情境 | 做法 |
|---|---|
| 同一個 Wi-Fi / 區網 | server 啟動時會印出 `http://192.168.x.x:8843`，直接給朋友 |
| 跨網際網路（最簡單） | `cloudflared tunnel --url http://localhost:8843`，把產生的網址給朋友 |
| 跨網際網路（常駐） | VPS 部署（見下方）、Tailscale，或路由器 port forwarding 8843 |

## VPS 部署（Ubuntu / Debian 為例）

```bash
# 1. 裝 Node.js 20（已有可跳過）
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 2. 取得程式碼並啟動
git clone https://github.com/jesmk522/missile-volleyball.git
cd missile-volleyball
npm install
node server.js            # 預設 8843；改 port 用 PORT=80 node server.js
```

確認 `http://<VPS_IP>:8843` 能開之後，建議兩件事：

**常駐執行（systemd）** — 建 `/etc/systemd/system/missile-volleyball.service`：

```ini
[Unit]
Description=Missile Volleyball game server
After=network.target

[Service]
WorkingDirectory=/opt/missile-volleyball
ExecStart=/usr/bin/node server.js
Environment=PORT=8843
Restart=always
User=www-data

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now missile-volleyball
```

**HTTPS（建議但非必須）** — 有網域的話用 Caddy 最省事，WebSocket 自動代理、憑證自動簽：

```bash
sudo apt install -y caddy
# /etc/caddy/Caddyfile：
#   game.example.com {
#       reverse_proxy localhost:8843
#   }
sudo systemctl reload caddy
```

沒有網域就直接用 `http://<VPS_IP>:8843` 也能玩（記得防火牆開 8843：`sudo ufw allow 8843`）。

> 技術備註：netcode 是 host-authoritative——房主跑完整物理模擬並以 30Hz 廣播狀態快照，
> 加入方只送輸入、本地用 lerp 平滑。guest 的操作延遲 ≈ 你們之間的 RTT。

## 操作

| 動作 | P1（澤倫斯基） | P2（普丁） |
|---|---|---|
| 移動 | A / D | ← / → |
| 跳躍 | W | ↑ |
| 殺球 | S 或 F | ↓ 或 Enter |

通用：`Space` 提早發球・`P` 暫停（單機）・`M` 靜音・`R` 重賽・`T` 回標題／離開房間

## 可調參數（index.html 開頭）

- `WIN_SCORE`：獲勝分數（預設 11）
- `GRAV_B / GRAV_P / P_SPEED / JUMP_V`：球與角色的物理手感
- `CITIES`：城市背景陣列，想加新城市就加一個 draw function

## 測試

```bash
node test-relay.js   # server 跑著時驗證房間中繼（create/join/relay/leave）
```
