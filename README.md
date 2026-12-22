# CSV Studio — Yerel CSV Düzenleyici ve Veri Yönetim Aracı

Tauri tabanlı, tamamen çevrimdışı çalışan modern bir CSV düzenleyici. Büyük CSV dosyalarını
hızlı bir tabloda açın, satır ve sütunları düzenleyin, içe aktarma sorunlarını uyarılarla
çözün ve verilerinizi dilediğiniz zaman güvenle dışa aktarın. Hiçbir veri buluta gönderilmez;
her şey yalnızca yerel makinenizde işlenir.

---

## Özellikler

### İçe Aktarma
- Dosya seçici veya sürükle-bırak ile CSV yükleme
- Otomatik kodlama algılama: UTF-8 (BOM'lu/BOM'suz), UTF-8 hatalıysa Windows-1254 (eski Excel ANSI)
- Otomatik ayraç algılama: `;`, `,`, sekme (Tab), `|`
- İçe aktarma sorunları için uyarı sistemi:
  - Başlıksız (isimsiz) sütunlar ve veri içeren fazla hücreler
  - Uyarıları tek tek veya toplu olarak düzeltme (sütunu yeniden adlandırma, fazla hücreleri temizleme)

### Tablo Görünümü
- Hızlı tablo görünümü ve sayfalama
- Sıralama, sütun bazında arama, global filtre
- Sütun göster/gizle ve sayfa başına satır sayısı seçimi

### Satır ve Sütun Yönetimi
- Satır ekleme, düzenleme ve silme (silme işleminde "Geri Al" imkânı)
- Yeni sütun ekleme
- **Sütun adını değiştirme** (satır içi düzenleme)
- Sütun silme — **isteğe bağlı yedekle birlikte**:
  - "Yedek al ve sil": sütun tanımı ve satır değerleri JSON yedeğine yazılır, sonradan geri getirilebilir
  - "Yedek almadan sil": gereksiz sütunlar için doğrudan kalıcı silme
- Silinen sütunları **seçerek geri getirme** (tümü değil, yalnızca seçilenler)
- Tek bir sütunun yedeğini, geri getirmeden bağımsız olarak **sonradan silme**

### Kaydetme ve Kurtarma
- Otomatik kaydetme (300 ms gecikmeli taslak)
- Kullanıcının anında bastığı **manuel kayıt tuşu**
- Sağ üstte animasyonlu bildirim (toast) mesajları
- Uygulama beklenmedik şekilde kapandığında, açılışta taslak kurtarma diyaloğu
- Eski taslağın otomatik yedeklenmesi

### Dışa Aktarma
- Özelleştirilebilir dışa aktarma: ayraç seçimi, başlık satırı, tırnaklama davranışı
- Adlandırılmış dosya önerisi ve güvenli yazma

### Arayüz
- Açık / koyu tema (sistem tercihi hatırlanır)
- Klavye dostu, erişilebilir ve tamamen yerelleştirilmiş (Türkçe) arayüz
- Gereksiz sağ tık menüleri devre dışı

---

## Teknoloji Yığını

| Katman       | Teknoloji                                              |
| ------------ | ----------------------------------------------------- |
| Masaüstü     | [Tauri v2](https://tauri.app/) (Rust kabuk)           |
| Arayüz       | React 19 + TypeScript                                 |
| Derleme      | Vite                                                  |
| Stil         | Tailwind CSS v4                                       |
| Tablo        | @tanstack/react-table                                 |
| CSV          | PapaParse                                             |
| İkonlar      | lucide-react                                          |

---

## Kurulum

### Ön Koşullar
- [Node.js](https://nodejs.org/) 18 veya üzeri
- [Rust](https://www.rust-lang.org/tools/install) (kararlı sürüm) ve Cargo
- Tauri sistem gereksinimleri (platforma özel derleme araçları, WebView2 vb.)
  - Kurulum ayrıntıları: <https://tauri.app/start/prerequisites/>

### Adımlar

```bash
# 1. Depoyu klonlayın
git clone <repo-url>
cd <proje-klasoru>

# 2. Bağımlılıkları yükleyin
npm install
```

---

## Geliştirme

```bash
# Yalnızca web arayüzü (tarayıcıda hızlı önizleme)
npm run dev

# Tauri masaüstü penceresiyle geliştirme (önerilen)
npm run tauri dev
```

---

## Derleme ve Paketleme

```bash
# Web varlıklarını derle (dist/ üretir)
npm run build

# Masaüstü uygulamasını paketle (kurulum dosyaları)
npm run tauri build
```

Paketlenen çıktılar `src-tauri/target/release/bundle/` altında oluşur.

---

## Proje Yapısı

```
.
├── src/                      # React arayüzü
│   ├── App.tsx               # Uygulama orkestrasyonu (durum, akışlar)
│   ├── components/
│   │   ├── layout/           # TopBar (üst çubuk)
│   │   ├── import/           # DropZone, RecoveryDialog (içe aktarma/kurtarma)
│   │   ├── table/            # DataTable, RowEditorSheet
│   │   ├── modals/           # ExportDialog, WarningsDialog, ColumnManagerDialog
│   │   └── ui/               # Ortak arayüz bileşenleri (Button vb.)
│   ├── hooks/                # useAutoSave, useTheme
│   ├── lib/
│   │   ├── csv.ts            # Ayrıştırma, kodlama/ayraç algılama, serileştirme
│   │   ├── storage.ts        # Yerel depolama (taslak + sütun yedekleri)
│   │   └── utils.ts          # Yardımcı fonksiyonlar
│   └── types/dataset.ts      # Veri modelleri
├── src-tauri/                # Rust kabuğu ve Tauri yapılandırması
│   ├── src/                  # main.rs, lib.rs
│   ├── capabilities/         # İzin tanımları
│   └── tauri.conf.json       # Uygulama yapılandırması
└── package.json
```

---

## Veri Saklama ve Gizlilik

Tüm veriler yalnızca yerel makinede tutulur; hiçbir içerik ağa gönderilmez.

- **Taslaklar:** `AppData` dizini altındaki `drafts/` klasöründe (atomik yazma ile)
- **Sütun yedekleri:** `AppData` dizini altındaki `backups/` klasöründe JSON olarak
- **Tarayıcı önizlemesi:** Veriler `localStorage` içinde tutulur

CSV dosyalarının yanında herhangi bir ek dosya oluşturulmaz.

---

## CSV Uyumluluğu

- Karakter kodlaması: UTF-8 (BOM'lu/BOM'suz) ve Windows-1254
- Ayraçlar: `;`, `,`, sekme (Tab), `|`
- Çift tırnaklı alanlar, gömülü yeni satır ve kaçış karakterleri desteklenir
- Başlık satırı tespiti ve başlıksız sütunların güvenli şekilde korunması
