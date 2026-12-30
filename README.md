# 3단·4단 접지 비교

아인동물의료센터 입원·퇴원 안내지를 3단과 4단으로 접었다 펴 보는 3D 페이지. https://bamsth.github.io/ain-leaflet-3d/

- `blender/leaflet.py` 실제 치수로 접힘 모형(GLB)과 책상 위 장면을 만든다: `blender -b -P blender/leaflet.py`
- `blender/textures.py` 인쇄용 PDF를 모형에 입힐 그림으로 바꾼다. 문구를 고치면 이것부터 다시 실행한다.
- `src/viewer.js` 화면 코드. 묶는 명령은 파일 첫 줄에 있다. 다시 올릴 때 `index.html`의 `app.js?v=` 숫자를 올린다.
- `assets/desk3.webp`는 링크 미리보기용 그림이다. 다시 렌더링하면 `desk3.png`가 나오므로 webp로 바꿔 넣는다.
