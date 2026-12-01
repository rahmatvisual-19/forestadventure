# Daftar Skill Terpasang di Antigravity

Dokumen ini merangkum seluruh skill yang terpasang di Antigravity Anda, dikelompokkan berdasarkan kegunaannya beserta penjelasan singkat.

---

## 1. Desain, UI/UX, Branding & Anti-Slop

### Kualitas UI & Anti-AI-Slop
| Skill | Kegunaan |
| :--- | :--- |
| `antislop` | Filter inti untuk mencegah hasil UI dan penulisan generik ala AI. |
| `antislop-ui` | Panduan visual, warna, layout, komponen, dan motion agar antarmuka terasa rapi dan terdesain. |
| `antislop-copywriting` | Panduan penulisan judul, tombol CTA, dan teks UI yang natural. |
| `antislop-code` | Merapikan komentar kode (hapus komentar slop generik, pertahankan komentar penting). |
| `antislop-human` | Aksesibilitas, kontras warna, navigasi keyboard, dan state fokus untuk pengguna nyata. |
| `antislop-layoutmobile` | Layout responsif lintas ukuran layar (HP hingga desktop), grid, overflow, dan tap target. |
| `unslop` | Memoles tampilan yang terlihat "vibecoded / AI-generated" menjadi desain produk yang berkarakter. |

### Desain, Sistem Visual & Interaktif
| Skill | Kegunaan |
| :--- | :--- |
| `ui-styling` | Styling antarmuka modern dengan Tailwind CSS dan komponen aksesibel ala shadcn/ui. |
| `ui-ux-pro-max` | Referensi gaya desain, palet warna, pasangan font, pedoman UX, dan tipe grafik. |
| `design` | Identitas brand, logo, mockup CIP, banner, ikon SVG, dan foto media sosial. |
| `design-system` | Arsitektur design token 3 lapis, CSS variables, skala tipografi/spacing, dan spesifikasi komponen. |
| `brand` | Konsistensi brand voice, identitas visual, dan panduan gaya merek. |
| `banner-design` | Desain banner untuk media sosial, iklan, hero website, dan cetak. |
| `slides` | Pembuatan presentasi HTML strategis dengan Chart.js dan layout responsif. |
| `canvas` | Membuat artefak analitik interaktif berbasis React di samping chat. |
| `generative_ui` | Merender widget HTML interaktif, diagram, dan visualisasi data langsung di chat. |

---

## 2. Pengembangan Mobile (Android, Flutter & Dart)

### Android
| Skill | Kegunaan |
| :--- | :--- |
| `android-cli` | Menggunakan CLI `android` untuk proyek, SDK, emulator, screenshot, dan inspeksi UI. |
| `android-device-hub` | Mengelola AVD/perangkat fisik dan mirroring/kontrol layar perangkat Android. |
| `compose-preview` | Merender pratinjau `@Preview` Jetpack Compose langsung di panel sidecar. |

### Flutter
| Skill | Kegunaan |
| :--- | :--- |
| `flutter-apply-architecture-best-practices` | Menerapkan arsitektur berlapis (UI, Logic, Data) pada proyek Flutter. |
| `flutter-build-responsive-layout` | Membangun layout adaptif mobile/tablet/desktop dengan `LayoutBuilder` & `MediaQuery`. |
| `flutter-fix-layout-issues` | Memperbaiki error layout Flutter (overflow, unbounded constraints). |
| `flutter-implement-json-serialization` | Membuat model class dengan `fromJson` dan `toJson`. |
| `flutter-setup-declarative-routing` | Konfigurasi routing deklaratif (`go_router`) & deep linking. |
| `flutter-setup-localization` | Menyiapkan multi-bahasa (`flutter_localizations`, `intl`, `l10n.yaml`). |
| `flutter-use-http-package` | Integrasi REST API (GET, POST, PUT, DELETE) dengan paket `http`. |
| `flutter-add-widget-preview` | Menambahkan pratinjau widget interaktif (`previews.dart`). |
| `flutter-add-widget-test` | Menulis widget test menggunakan `WidgetTester`. |
| `flutter-add-integration-test` | Menyiapkan dan membuat integration test alur pengguna Flutter. |

### Dart
| Skill | Kegunaan |
| :--- | :--- |
| `dart-add-unit-test` | Menulis unit test dengan `package:test`. |
| `dart-build-cli-app` | Struktur aplikasi command-line Dart dan exit codes. |
| `dart-collect-coverage` | Mengumpulkan cakupan tes (LCOV coverage report). |
| `dart-fix-runtime-errors` | Mengambil stack trace runtime error, memperbaiki bug, dan memverifikasi via hot reload. |
| `dart-generate-test-mocks` | Membuat mock object dengan `mockito` dan `build_runner`. |
| `dart-migrate-to-checks-package` | Migrasi assertion dari `package:matcher` ke `package:checks`. |
| `dart-resolve-package-conflicts` | Menyelesaikan konflik versi dependensi saat `pub get`. |
| `dart-run-static-analysis` | Menjalankan `dart analyze` dan perbaikan otomatis `dart fix --apply`. |
| `dart-setup-ffi-assets` | Kompilasi & bundling library native C/C++ via Native Assets hooks. |
| `dart-use-ffigen` | Generate otomatis binding FFI C/Objective-C/Swift dengan `ffigen`. |
| `dart-use-pattern-matching` | Menerapkan switch expressions dan pattern matching modern di Dart. |
| `dart-use-primary-constructors` | Menulis dan migrasi ke sintaks primary constructor Dart. |
| `dart-write-documentation` | Menulis komentar dokumentasi API `///` sesuai Effective Dart. |

---

## 3. Gemini API, Google Developer & AI Agent SDK

| Skill | Kegunaan |
| :--- | :--- |
| `gemini-api-dev` | Integrasi Gemini API (teks, multimodal, gambar, video, TTS, structured output, function calling). |
| `gemini-live-api-dev` | Aplikasi streaming real-time 2 arah (audio/video/teks WebSocket) dengan Gemini Live API. |
| `gemini-omni-flash-api` | Generasi & pengeditan video dengan Gemini Omni 1.1 Flash via `google-genai`. |
| `google-antigravity-sdk` | Merancang dan men-debug agen AI otonom & multi-agen dengan Google Antigravity SDK. |
| `retrieving-developer-knowledge` | Mencari dan merangkum dokumentasi resmi Google Developer (GCP, Android, Web, Flutter, Firebase, Gemini). |

---

## 4. Google Cloud, BigQuery & Data Engineering (Data Agent Kit)

### Setup, Autentikasi & Keamanan GCP
| Skill | Kegunaan |
| :--- | :--- |
| `dak-setup` | Konfigurasi proyek GCP, region, dan integrasi layanan Data Agent Kit (DAK). |
| `google-cloud-auth-verification` | Verifikasi pra-eksekusi kredensial `gcloud` dan Application Default Credentials (ADC). |
| `resolving-mcp-region-configs` | Memperbaiki placeholder region pada konfigurasi MCP server regional GCP. |
| `enforcing-resource-attribution` | Menegakkan pelabelan resource saat menjalankan perintah CLI `bq` / `gcloud`. |
| `accidental-data-loss-prevention` | Pengaman wajib konfirmasi sebelum perintah destruktif (DROP TABLE, hapus bucket/project GCP). |

### Data Pipeline, SQL, Spark & Machine Learning
| Skill | Kegunaan |
| :--- | :--- |
| `discovering-gcp-data-assets` | Menemukan dan memeriksa metadata/skema aset data di BigQuery, BigLake, dan Spanner. |
| `gcp-data-pipelines` | Panduan utama membangun dan mengelola pipeline data di GCP. |
| `gcp-pipeline-orchestration` | Membuat & deploy orkestrasi DAG di Google Cloud Composer. |
| `gcp-spark-troubleshooting` | Debugging dan Root Cause Analysis (RCA) untuk job Spark/Dataproc yang gagal. |
| `bigquery-sql` | Optimasi query SQL BigQuery untuk efisiensi biaya dan performa. |
| `bigquery-data-transfer-service` | Inspeksi konfigurasi pipeline ingest BigQuery Data Transfer Service (DTS). |
| `dataform-bigquery` | Membuat dan memodifikasi pipeline ELT Dataform (`.sqlx`) untuk BigQuery. |
| `dbt-bigquery` | Membuat, memodifikasi, dan mengoptimasi model dbt untuk BigQuery. |
| `data-autocleaning` | Pembersihan data dan standar kualitas data otomatis di pipeline BigQuery/Dataform/dbt. |
| `schema-mapping` | Merancang rencana pemetaan skema (Mapping Manifesto) untuk integrasi banyak tabel. |
| `ml-best-practices` | Praktik terbaik analisis data, klasifikasi, regresi, clustering, forecasting, dan evaluasi model. |
| `managing-python-dependencies` | Manajemen virtual environment dan dependensi Python yang bersih. |
| `building-data-apps` | Membangun aplikasi data (plugin DAK). |
| `gcp-dataflow` | Membangun pipeline Apache Beam / Cloud Dataflow (plugin DAK). |
| `gcp-pipeline-resource-provisioning` | Provisioning infrastruktur pipeline data GCP (plugin DAK). |
| `gcp-spark` | Menjalankan workload PySpark / Dataproc Serverless (plugin DAK). |
| `notebook-guidance` | Panduan pembuatan dan eksekusi notebook data (plugin DAK). |
| `google-maps-platform` | Integrasi layanan Google Maps Platform. |
| `sdk` | Panduan SDK terkait plugin terpasang. |

---

## 5. Produktivitas, Git/PR, Dokumen & Kustomisasi Antigravity

### Git, PR, Otomasi & Dokumen
| Skill | Kegunaan |
| :--- | :--- |
| `babysit` | Memantau PR hingga siap merge (triage komentar, resolusi konflik, perbaikan CI). |
| `split-to-prs` | Memecah perubahan besar menjadi beberapa Pull Request kecil yang mudah direview. |
| `loop` | Menjalankan prompt atau skill secara berulang pada interval waktu tertentu dalam sesi aktif. |
| `automation` | Merancang dan menjadwalkan tugas otomatis latar belakang (cron/recurring). |
| `gdocs` | Membaca, membuat, mengedit, memformat, dan mengekspor Google Docs. |

### Kustomisasi & Ekstensi Antigravity / IDE
| Skill | Kegunaan |
| :--- | :--- |
| `antigravity-guide` | Panduan lengkap penggunaan dan konfigurasi Google Antigravity (CLI, IDE, SDK, slash commands). |
| `agy-customizations` | Referensi sistem kustomisasi Antigravity (prioritas pemuatan skill, rule, plugin, hook, MCP). |
| `plugin` | Mengelola dan membuat bundle plugin (skill, agent, rule, MCP, hook). |
| `find-skills` | Mencari dan menemukan skill yang tersedia untuk diinstal. |
| `create-skill` | Membuat file `SKILL.md` baru dari nol. |
| `create-rule` | Membuat aturan persisten (`RULE.md` / `AGENTS.md`) untuk standar coding proyek. |
| `create-hook` | Membuat hook otomatis (`hooks.json`) pada event agen. |
| `workflow-skill-creator` | Mengemas alur kerja yang baru diselesaikan menjadi skill yang bisa dipakai ulang. |
| `run-workflow` | Menulis skrip orkestrasi Python multi-agen dengan `run_workflow`. |
| `migrate-workflows` | Migrasi workflow lama menjadi format skill modern. |
| `migrate-agent-settings` | Impor konfigurasi MCP/skill/rule dari Claude Code, Cursor, Codex, atau Gemini CLI. |
| `mcp-app-development` | Membangun, memaketkan, dan men-debug MCP App dengan UI interaktif. |
| `conversations` | Mengelola daftar percakapan Antigravity lokal secara programatis (rename, pin, archive, dll.). |
| `ui-plugin-navigation` | Menampilkan tombol cepat untuk membuka panel sidecar UI plugin. |
| `statusline` | Kustomisasi tampilan status bar CLI. |
| `update-cli-config` | Mengubah pengaturan konfigurasi CLI (`~/.cursor/cli-config.json`). |
| `update-cursor-settings` | Mengubah pengaturan editor (`settings.json`). |
| `swarm_monitor` | Khusus worker monitor pada sesi `/swarm` aktif. |
| `swarm_pane` | Khusus koordinator untuk memperbarui tampilan Overview UI pada sesi `/swarm`. |

---

## 6. Riset Sains (Biologi, Genomik, Kimia & Literatur Ilmiah)

### Biologi Struktural & Protein
| Skill | Kegunaan |
| :--- | :--- |
| `alphafold-database-fetch-and-analyze` | Mengambil & menganalisis struktur prediksi protein AlphaFold (pLDDT, domain, disorder). |
| `biomolecular-structure-viewer` | Visualisasi 3D interaktif struktur protein/asam nukleat via Mol* sidecar. |
| `foldseek-structural-search` | Pencarian kemiripan struktur 3D protein terhadap database PDB/AlphaFold/CATH. |
| `human-protein-atlas-database` | Mengambil data ekspresi protein dan lokalisasi spasial dari Human Protein Atlas. |
| `interpro-database` | Identifikasi domain, famili protein, dan anotasi GO via InterPro. |
| `ncbi-sequence-fetch` | Mengambil sekuens protein dan nukleotida dari NCBI E-utilities. |
| `pdb-database` | Mencari dan mengunduh struktur 3D eksperimental dari RCSB PDB. |
| `protein-sequence-msa` | Multiple Sequence Alignment (MSA) protein menggunakan EBI Clustal Omega. |
| `protein-sequence-similarity-search` | Pencarian homolog sekuens protein menggunakan MMseqs2 / BLAST. |
| `pymol` | Render, superposisi, pengukuran jarak, dan analisis struktur molekul di PyMOL. |
| `reactome-database` | Analisis jalur biologis (pathway enrichment) dan hierarki reaksi di Reactome. |
| `string-database` | Analisis jejaring interaksi protein-protein (PPI) via STRING. |
| `uniprot-database` | Mengambil metadata, fungsi, taksonomi, dan sekuens protein dari UniProtKB. |

### Genomik
| Skill | Kegunaan |
| :--- | :--- |
| `alphagenome-atlas-website-links` | Membuat tautan eksplorasi varian/lokus di AlphaGenome Atlas. |
| `alphagenome-single-variant-analysis` | Analisis efek varian non-coding (ekspresi RNA, kromatin, splicing) via AlphaGenome API. |
| `alphagenome-variant-impact-score` | Menghitung skor dampak fungsional varian (AVI) dan pemindaian mutagenesis saturasi. |
| `clinvar-database` | Cek signifikansi klinis & patogenisitas varian genetik manusia di ClinVar. |
| `dbsnp-database` | Pemetaan rsID, koordinat VCF, dan frekuensi alel di NCBI dbSNP. |
| `embl-ebi-ols` | Pencarian istilah dan hierarki ontologi biomedis (GO, DOID, HP) di EMBL-EBI OLS. |
| `encode-ccres-database` | Query elemen cis-regulasi (cCREs) dan data eksperimen ENCODE. |
| `ensembl-database` | Translasi ID gen/transkrip/protein, sekuens genomik, dan prediksi efek varian (VEP). |
| `gnomad-database` | Frekuensi alel populasi dan metrik constraint gen (pLI, LOEUF) di gnomAD. |
| `gtex-database` | Data ekspresi RNA kuantitatif dan eQTL lintas 54 jaringan manusia di GTEx. |
| `jaspar-database` | Profil ikatan faktor transkripsi (PFM/PWM) dari database JASPAR. |
| `opentargets-database` | Asosiasi target-penyakit dan penemuan target obat di Open Targets Platform. |
| `quickgo-database` | Pemetaan gen ke Gene Ontology (GO) via QuickGO REST API. |
| `ucsc-conservation-and-tfbs` | Skor konservasi evolusioner (phyloP/phastCons) dan situs ikatan TF dari UCSC. |
| `unibind-database` | Dataset situs ikatan TF tervalidasi eksperimental dari UniBind. |

### Kimia & Cheminformatics
| Skill | Kegunaan |
| :--- | :--- |
| `chembl-database` | Query molekul bioaktif, target obat, dan data IC50/Ki di ChEMBL. |
| `cheminformatics-cofolding` | Persiapan co-folding kompleks protein-ligan (AlphaFold 3, Boltz-2) dan analisis PLIF. |
| `cheminformatics-core` | Deskriptor fisikokimia RDKit (MW, cLogP, TPSA, SA score), alert PAINS, enumerasi pustaka. |
| `cheminformatics-doc2mol` | Ekstraksi struktur kimia valid dari paten, literatur, dan tabel Markush. |
| `cheminformatics-ml` | Pelatihan dan evaluasi model QSAR/SAR/ADMET untuk seri kimia. |
| `cheminformatics-physics` | Konformer 3D, docking AutoDock Vina/smina, scan torsi, dan dinamika molekul OpenMM. |
| `cheminformatics-reactions` | Retrosintesis, rute sintesis multi-tahap, stereokimia, dan mekanisme reaksi 2D. |
| `pubchem-database` | Pencarian senyawa, SMILES, properti kimia, dan bioaktivitas di PubChem. |
| `rdkit-general` | Penggambaran struktur kimia 2D bergaya publikasi ACS dan ekspor ChemDraw. |
| `credentials` | Pengelolaan API key dan kredensial secara aman. |
| `uv` | Verifikasi dan instalasi package manager Python `uv`. |

### Literatur Ilmiah & Regulasi
| Skill | Kegunaan |
| :--- | :--- |
| `literature-search-arxiv` | Pencarian dan pengunduhan paper/preprint ilmiah di arXiv. |
| `literature-search-biorxiv` | Pencarian preprint ilmu hayati dan medis di bioRxiv & medRxiv. |
| `literature-search-europepmc` | Pencarian literatur biomedis dan teks lengkap open-access di Europe PMC. |
| `literature-search-openalex` | Pencarian makalah akademik, penulis, sitasi, dan bibliometrik di OpenAlex. |
| `pubmed-database` | Pencarian abstrak, uji klinis, dan teks lengkap biomedis di PubMed / PMC. |
| `clinical-trials-database` | Pencarian uji klinis berdasarkan penyakit, obat, fase, atau NCT ID di ClinicalTrials.gov. |
| `openfda-database` | Query data regulasi, efek samping obat, recall, dan label produk via openFDA API. |
| `predictingthepast` | Restorasi, atribusi, dan penanggalan teks prasasti kuno (Latin/Yunani Kuno) via Aeneas/Ithaca. |
| `science-overview` | Ringkasan fitur dan plugin sains di Antigravity. |

---

> **Tips:** Jika sehari-hari Anda hanya fokus pada pengembangan web/mobile, Anda dapat menonaktifkan plugin sains atau Google Cloud Data Agent Kit di **Plugins Manager** agar pemuatan konteks lebih ringan.
