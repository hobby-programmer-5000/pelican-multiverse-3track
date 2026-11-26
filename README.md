# Pelican Multiverse · 3-Track Showdown

<p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <a href="https://github.com/hobby-programmer-5000/pelican-multiverse-3track/releases/tag/v1.0.0"><img src="https://img.shields.io/badge/1080p%20Videos-Release%20v1.0.0-10b981.svg" alt="1080p Videos" /></a>
  <img src="https://img.shields.io/badge/Format-1920x1080%20%40%2030fps%20(40.0s)-334155.svg" alt="Format" />
  <a href="https://github.com/antigravity-bot"><img src="https://img.shields.io/badge/Co--built%20with-Google%20Antigravity-4285f4.svg" alt="Google Antigravity" /></a>
</p>

<p>
  <img src="https://github.com/hobby-programmer-5000.png?size=48" width="24" height="24" align="absmiddle" alt="hobby-programmer-5000" />
  <a href="https://github.com/hobby-programmer-5000"><code>@hobby-programmer-5000</code></a>
  &nbsp;×&nbsp;
  <img src="https://github.com/antigravity-bot.png?size=48" width="24" height="24" align="absmiddle" alt="antigravity-bot" />
  <a href="https://github.com/antigravity-bot"><code>@antigravity-bot</code></a>
</p>

자전거를 탄 펠리컨이 다섯 개의 차원을 가로지르는 40초 단편 영상을 **세 가지 파이프라인**으로 각각 구현하고, 같은 타임라인과 사운드트랙에 맞춰 2×2 1080p 비교 영상으로 묶은 실험 저장소입니다.

배경만 바꾸면 캐릭터가 화면에서 붕 뜹니다. 이 프로젝트는 배경 차원이 바뀔 때 **펠리컨과 자전거의 재질·조형·표현 매질도 함께 변신하도록** 세 트랙 모두 설계했습니다.

- **전체 1080p MP4 다운로드 (단독 3종 + 2×2 비교 합본):** [Release v1.0.0](https://github.com/hobby-programmer-5000/pelican-multiverse-3track/releases/tag/v1.0.0)

---

## 2×2 동기화 비교 미리보기

1920×1080 화면을 960×540 네 구역으로 나눠 세 트랙을 크롭 없이 16:9 비율 그대로 동시 재생합니다. 우측 하단에는 현재 차원과 시각, API 비용을 표시하는 30fps 타임라인 대시보드를 배치했습니다.

![3-Track 2x2 Synchronized Comparison Contact Sheet](./assets/comparison_contact_sheet_12f.jpg)

---

## 공통 40초 타임라인 (5개 차원)

세 트랙 모두 1920×1080 @ 30fps(1,200프레임), 120 BPM 기준의 동일한 전환 구간을 공유합니다. 모든 차원에서 펠리컨은 화면 왼쪽에서 오른쪽으로 주행합니다.

| 차원 | 구간 | 배경 표현 | 캐릭터·자전거 동시 변신 |
|---|---|---|---|
| Dim 0 · Blueprint CAD | 0.0–5.5s | 남색 제도판 격자, 회전하는 3D 푸리에 원궤적 | 발광 시안 와이어프레임 펠리컨과 32스포크 설계도 자전거 |
| Dim 1 · Watercolor Sketchbook | 5.5–13.5s | 크림색 수채화지, 웃는 태양, 빨간 지붕 오두막, 울타리 고양이 | 먹선 윤곽과 수채 물감 질감을 입힌 2D 일러스트 펠리컨 |
| Dim 2 · Sunlit 3D Coast | 13.5–24.0s | 지중해풍 석조 고가도로, 테라코타 상점, 등불, 바다, 열기구 | 황금빛 림라이트가 비치는 조형 3D 셀/구아슈 펠리컨 |
| Dim 3 · Cyber Rain Night | 24.0–33.5s | 빗속 네온 골목, 젖은 아스팔트 웅덩이 반사, 부두 이륙 | Track 1·2는 3D 복셀 사이버 펠리컨, Track 3은 빗물 젖은 실사 깃털 펠리컨 |
| Dim 4 · Gold Origami Astral | 33.5–40.0s | 보라빛 성운, 접힌 종이학 떼, 하늘 등불, 대형 포털 링 5개 | 상아빛 종이와 금박으로 접은 각진 오리가미 펠리컨과 아스트롤라베 바퀴 |

---

## 트랙별 워크플로와 캐릭터+배경 동시 변신 구현

### Track 1 · Three.js + WebGL2 Custom GLSL (`tracks/track1_threejs_glsl/`)

실시간 WebGL2 렌더링에 커스텀 GLSL 셰이더 6종과 `EffectComposer`(`UnrealBloomPass`, `OutputPass`)를 조합했습니다.

- **동시 변신 구조:** 바퀴 회전, 크랭크 기어비(52T/18T), 2-bone 해석적 다리 IK, 몸통 상하 반동, 코너링 뱅킹(14°), 비행 궤적을 계산하는 공용 포즈 함수 `computeHeroPose(t)` 하나를 두고, 그 아래에 서로 다른 형상의 캐릭터 리그 5개를 매달아 차원 경계에서 전환합니다.
- **5개 캐릭터 리그 구현:**
  - Dim 0은 면을 채우지 않은 시안 와이어프레임 리브와 발광 스카프로 구성합니다.
  - Dim 1은 HTML Canvas 2D로 잉크 윤곽과 수채 번짐을 직접 그려 만든 평면 컷아웃 리그를 12fps 스텝으로 구동합니다. 2D 배경과 캐릭터에는 `toneMapped: false`를 적용해 크림색 종이가 회색으로 눌리지 않게 유지합니다.
  - Dim 2는 `LatheGeometry` 몸통과 3단 겹침 날개에 3밴드 셀 셰이더와 노멀 압출(`BackSide`) 잉크 외곽선을 붙이고, 배경에는 커스텀 GLSL 하늘 돔과 프레넬 바다 셰이더를 씁니다.
  - Dim 3은 `InstancedMesh` 블록으로 펠리컨과 스카프를 실제 3D 복셀로 조립하고, 도로 바닥에는 빗물 파문 셰이더를 입힌 `THREE.Reflector`를 배치합니다.
  - Dim 4는 `flatShading: true` 다각형 종이접기 메시와 금박 접힘선, 이중 회전 아스트롤라베 바퀴를 조합합니다.
- **전환 연출:** Dim 0→1 구간에는 찢어진 종이 경계선 와이프를, Dim 2→3 구간에는 휘도 샘플링 기반 ASCII/RGB 글리치 오버레이를 합성합니다.
- **렌더링:** Playwright로 헤드리스 Chromium에서 `window.renderAt(t)`를 프레임 단위로 호출하고, PNG 스트림을 FFmpeg에 파이핑해 1080p 30fps MP4로 인코딩합니다.

<details>
<summary>Track 1 10키프레임 컨택트 시트 보기</summary>

![Track 1 Contact Sheet](./assets/track1_contact_sheet.jpg)

</details>

---

### Track 2 · Pure Blender 5.3 EEVEE Next (`tracks/track2_blender53/`)

외부 에셋 파일 없이 Python(`bpy`) 스크립트로 씬, 머티리얼, 조명, 컴포지터, 애니메이션을 모두 생성하고 Blender 5.3 `BLENDER_EEVEE`(EEVEE Next)로 렌더링했습니다.

- **동시 변신 구조:** `Hero_MotionBody` 아래에 바퀴·크랭크·페달·엉덩이·허벅지·정강이·발·몸통·부리주머니·날개 조인트 Empty 계층을 하나만 만듭니다. 기본 펠리컨·자전거 템플릿 메시를 다섯 컬렉션으로 복제한 뒤, **컬렉션마다 다른 Blender 모디파이어와 셰이더를 적용**해 공용 조인트에 페어런팅합니다.
- **5종 Blender 모디파이어 변신:**
  - Dim 0: `WIREFRAME`(`use_replace=True`) 모디파이어 + 시안/레드/골드 Emission 셰이더
  - Dim 1: `Diffuse -> ShaderToRGB -> Constant ColorRamp` 툰 셰이더 + 법선 반전 `SOLIDIFY`(`use_flip_normals=True`, 백페이스 컬링) 먹선 외곽선 + 12fps 스텝 애니메이션
  - Dim 2: `SUBSURF`(레벨 2) 곡면 세분화 + 서브서피스/림라이트 PBR + 석조 고가도로·등불·바다
  - Dim 3: `REMESH`(`mode='BLOCKS'`, octree depth 4–5)로 펠리컨 해부학 메시를 진짜 3D 복셀 블록으로 변환 + `SPOT` 헤드라이트 + 거칠기 `0.012` 웅덩이 스크린 레이트레이싱 반사 + 볼류메트릭 안개
  - Dim 4: `DECIMATE`(`COLLAPSE`, `use_collapse_triangulate=True`) + `EDGE_SPLIT`(0°) 평면 셰이딩으로 각진 종이접기 면 분할 + 금박 머티리얼 + 절차적 Voronoi 성운 월드 셰이더
- **후처리 및 렌더 설정:** Blender 5.3의 `CompositorNodeTree` + `NodeGroupOutput` 구조에 `CompositorNodeGlare`(Fog Glow)를 연결하고 `AgX - Punchy` 색 관리를 적용했습니다. 백그라운드 렌더에서는 `compositor_device = "GPU"`, 차원별 레이트레이싱 선택 활성화를 켜 RTX 2070 Max-Q 기준 프레임 렌더 시간을 단축했습니다.

<details>
<summary>Track 2 6키프레임 컨택트 시트 보기</summary>

![Track 2 Contact Sheet](./assets/track2_contact_sheet.jpg)

</details>

---

### Track 3 · Gemini Nano Banana 2.1 + Omni 1.2 Flash (`tracks/track3_omni_hybrid/`)

이미지 모델로 다섯 차원의 시작·끝 시각 기준을 먼저 고정한 뒤, 비디오 모델의 양끝 프레임 보간(first-and-last-frame interpolation)으로 구간별 전환 클립을 병렬 생성하는 2단계 파이프라인입니다.

- **1단계 · 5장 키프레임 고정 (`gemini-nano-banana-2.1`):** 다섯 차원(`K0`–`K4`) 모두 같은 16:9 구도, 같은 펠리컨·자전거 실루엣 크기, 왼쪽→오른쪽 주행 방향을 유지하면서 배경과 캐릭터 매질만 완전히 다른 키프레임 5장을 생성했습니다. (`tracks/track3_omni_hybrid/keyframes/`에 5장 모두 포함)
- **2단계 · 4×10초 병렬 보간 (`gemini-omni-1.2-flash`):** `K0→K1`, `K1→K2`, `K2→K3`, `K3→K4` 네 쌍을 각각 `first_frame`과 `last_frame`으로 전달해 1080p 10초 전환 영상 4편을 병렬 호출합니다. `google-genai` SDK에서 `v1beta` 엔드포인트와 Files API URI 전달을 사용합니다.
- **3단계 · 경계 정합 스티칭:** 인접 클립이 `K1`, `K2`, `K3` 프레임을 공유하므로 2~4번 클립 첫 1프레임을 잘라 경계 중복 정지를 없애고, 각 클립을 10.000초(30fps)에 맞춰 이어 붙인 뒤 공유 마스터 음원을 입힙니다.

<details>
<summary>Track 3 16프레임 컨택트 시트 보기</summary>

![Track 3 Contact Sheet](./assets/track3_contact_sheet.jpg)

</details>

---

## 3개 트랙 실측 비교

모든 영상은 RTX 2070 Max-Q(8 GB VRAM) Windows 환경에서 렌더링하고 합성했습니다. 공유 사운드트랙은 `lyria-3.5` 기본 음원(`$0.08`)에 전환 효과음을 믹싱해 `-13.4 LUFS`, True Peak `-2.3 dBFS`로 맞췄습니다.

| 항목 | Track 1 (Three.js + GLSL) | Track 2 (Blender 5.3 EEVEE) | Track 3 (Nano Banana + Omni) |
|---|---|---|---|
| 캐릭터 변신 기법 | 공용 IK 아래 5개 독립 리그 교체 | 공용 조인트 아래 5종 모디파이어 | 5장 키프레임 간 신경망 비디오 보간 |
| 출력 파일 크기 | 91.9 MB | 70.7 MB | 102.4 MB (네이티브 음원판 102.1 MB) |
| 렌더 / 생성 시간 | 6분 20초 (1,200프레임) | 약 38분 (1,200프레임) | 약 2분 20초 (4편 병렬, 최장 139.1초) |
| API 비용 (USD) | `$0.00` | `$0.00` | `$4.33` (이미지 5장 `$0.17` + 1080p 40초 `$4.16`) |
| 장점 | 완전 결정론, 인터랙티브 웹 재생, 정밀한 전환 제어 | 실제 3D 조명·반사·모디파이어, `.blend` 직접 편집 가능 | 회화·실사 깃털·유체 변형 질감이 가장 자연스럽고 제작이 빠름 |
| 제약 | 실사 깃털·유체 표현에 기하학적 한계 | 로컬 GPU 렌더 시간이 가장 김 | 클립 중간 프레임의 물리 수치 제어 불가, 초당 API 과금 |

전체 프로젝트 누적 API 실비는 공유 오디오(`$0.08`)를 포함해 총 `$4.41`입니다.

---

## 저장소 구조

```text
pelican-multiverse-3track/
├── LICENSE
├── README.md
├── package.json
├── assets/
│   ├── comparison_contact_sheet_12f.jpg
│   ├── track1_contact_sheet.jpg
│   ├── track2_contact_sheet.jpg
│   └── track3_contact_sheet.jpg
└── tracks/
    ├── track1_threejs_glsl/      # Three.js + GLSL 셰이더 6종 + 5종 모핑 리그 + 렌더러
    ├── track2_blender53/         # Blender 5.3 bpy 씬·머티리얼·모디파이어 빌더
    ├── track3_omni_hybrid/       # 5장 키프레임 + Omni 1.2 Flash 배치·스티칭 스크립트
    └── comparison/               # 2x2 1080p 비교 영상 및 타임라인 대시보드 합성기
```

---

## 로컬 실행 방법

### Track 1 (Three.js + GLSL)

```bash
npm install
# 브라우저 미리보기: 정적 서버로 루트를 연 뒤 tracks/track1_threejs_glsl/index.html 접속
# 헤드리스 10키프레임 미리보기 / 1,200프레임 1080p 렌더링 (Chrome/Edge + FFmpeg 필요)
node tracks/track1_threejs_glsl/render_track1.mjs --preview
node tracks/track1_threejs_glsl/render_track1.mjs --final
```

### Track 2 (Blender 5.3 EEVEE Next)

```bash
# Blender 5.3 설치 및 Pillow, FFmpeg 필요
blender --background --factory-startup --python tracks/track2_blender53/build_pelican_blender53.py -- --preview
blender --background --factory-startup --python tracks/track2_blender53/build_pelican_blender53.py -- --final --samples 8
```

### Track 3 (Gemini Omni 1.2 Flash) & 2×2 비교 영상 합성

```bash
pip install google-genai pillow
export GEMINI_API_KEY="your-api-key"

python tracks/track3_omni_hybrid/run_omni_batch.py --jobs tracks/track3_omni_hybrid/jobs.example.json
python tracks/track3_omni_hybrid/stitch_track3.py
python tracks/comparison/build_comparison.py
```

공유 사운드트랙을 입히려면 `audio/pelican_master.m4a` 위치에 오디오 파일을 두면 각 스크립트가 자동으로 머징합니다. 파일이 없으면 비디오 전용 MP4를 생성합니다.

---

## Contributors

| Contributor | Role | Scope |
|---|---|---|
| <img src="https://github.com/hobby-programmer-5000.png?size=48" width="24" height="24" align="absmiddle" alt="hobby-programmer-5000" /> [`@hobby-programmer-5000`](https://github.com/hobby-programmer-5000) | Human Director & Producer | 펠리컨 멀티버스 컨셉 기획, 배경과 캐릭터의 동시 차원 변신 방향 지시, 3트랙 병렬 비교 구성 결정, 시각 검수 및 MIT 공개 배포 승인 |
| <img src="https://github.com/antigravity-bot.png?size=48" width="24" height="24" align="absmiddle" alt="antigravity-bot" /> [`@antigravity-bot`](https://github.com/antigravity-bot) | AI Engineering & Graphics Co-Developer (`Google Antigravity`) | Track 1 WebGL2/GLSL 셰이더 및 5종 모핑 리그 구현, Track 2 Blender 5.3 `bpy` 모디파이어 파이프라인 작성, Track 3 키프레임·보간 배치 스크립트 및 2×2 비교 영상 합성기 구현 |

---

## License

This project is released under the [MIT License](./LICENSE). Copyright (c) 2026 `hobby-programmer-5000`.

---

## References

- Three.js documentation and WebGL2 post-processing (`EffectComposer`, `UnrealBloomPass`, `Reflector`): https://threejs.org/
- Blender 5.3 documentation (EEVEE, Modifiers, Compositor, Python API `bpy`): https://docs.blender.org/
- Google AI Studio — Gemini Omni Flash video generation and interpolation guide: https://aistudio.google.com/docs/omni.md
- Google AI Studio — Gemini Interactions API overview: https://aistudio.google.com/docs/interactions-overview.md
- Google AI Studio — Gemini API pricing (`gemini-nano-banana-2.1`, `gemini-omni-1.2-flash`, `lyria-3.5`): https://aistudio.google.com/docs/pricing
- Google GenAI Python SDK (`google-genai`): https://github.com/googleapis/python-genai
- FFmpeg filtergraph, loudness normalization (`ebur128`), and H.264 encoding documentation: https://ffmpeg.org/documentation.html
- Playwright headless browser automation documentation: https://playwright.dev/
