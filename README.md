# TEE 模擬器

用瀏覽器開 `index.html` 即可（建議 Chrome 或 Edge），不需安裝、可離線使用。

## 操作

| 動作 | 鍵盤 | 滑桿 |
|---|---|---|
| 前進 / 退出 | W / S | 深度 |
| 左轉 / 右轉 | A / D | 旋轉 |
| Anteflex / Retroflex | ↑ / ↓ | 前後屈 |
| 左屈 / 右屈 | ← / → | 左右屈 |
| Omniplane 減 / 加 | Q / E | Omniplane |
| 凍結 | 空白鍵 | |

- 3D 視窗可拖曳旋轉、滾輪縮放（手機：單指旋轉、雙指縮放）。
- 開 Color Doppler 後，點影像可移動取樣框。

### 手機／平板（觸控盤）

| 控制 | 操作 |
|---|---|
| 搖桿 | 往上 Ante、往下 Retro，往左右為左屈／右屈；推得越遠動得越快，放開就停；點兩下前後屈與左右屈回正 |
| 退／進 | 按住持續退出／前進，剛按下時較慢，按久會加速，輕點可微調 |
| ⟲／⟳ | 左轉／右轉 |
| −／+ | Omniplane |
| 探頭回正 | 回到起始位置（31 cm、0°） |
| 改用滑桿 | 切回滑桿（含影像深度、Gain），會記住選擇 |
| 切面列表 | 從下方拉出 28 個切面 |

直式、橫式都可以用。

## 安裝成 App（PWA）

放到 https 網址（例如 GitHub Pages）後：
- iPhone／iPad：用 Safari 開啟 →「分享」→「加入主畫面」
- Android：用 Chrome 開啟 → 選單 →「安裝應用程式」
- 電腦：Chrome／Edge 網址列右側的安裝圖示

第一次開啟後即可離線使用。相關檔案：`manifest.webmanifest`、`sw.js`、`icons/`。修改 `index.html` 後，app 下次開啟時就會更新；若新增其他要離線使用的檔案，請把它加入 `sw.js` 的 `CORE` 清單，並更新 `VERSION`。

## 模型的範圍

- 解剖是**參數化模型**（數學定義的腔室、瓣膜與血管），不是真實 CT。比例與相對位置依常見成人解剖估計，用途是空間定向與切面訓練，不能用來練定量測量。
  - RV 包在 LV 的中隔側，與 LV 共用同一片 IVS：短軸呈新月形、4C 呈三角形；有 moderator band、前乳頭肌與心尖小樑。
  - LA 與 RA 共用一片 IAS，fossa ovalis 處較薄。
  - LV 乳頭肌由心室壁長出（不是漂在腔內）。
  - 心外膜脂肪在 AV groove、室間溝、房間溝較厚；壁層心包是脂肪外側的亮線，積液位於兩者之間。
- 影像是合成的：有 speckle、衰減、鏡面反射、深度造成的側向解析度下降；沒有模擬旁瓣、混響等完整偽影。
- 血流是簡化的向量場，用來呈現方向與時相，流速不代表真實血行動力學。
- 探頭可穿過組織，沒有碰撞檢查，也不模擬胃內空氣或貼壁不良。

## 重新校正與驗證

```
node tools/calibrate.mjs          # 由解剖地標求解 28 個切面的探頭參數，寫回 index.html
python tools/verify.py            # 用畫面實際的標籤，比對 ASE/SCA 2013 的方位與結構敘述
python tools/sheet.py 輸出資料夾   # 產生全部切面的超音波 / 解剖對照圖
```

`verify.py` 和 `sheet.py` 需要 Python 的 `playwright` 與 Microsoft Edge。

依據：Hahn RT, et al. Guidelines for performing a comprehensive transesophageal echocardiographic examination. J Am Soc Echocardiogr 2013;26:921-64.
