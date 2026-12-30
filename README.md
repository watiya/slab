# Slab

실제 지도로 만든 종이 동네 모형. 북촌과 여의도부터 파리, 베이징 자금성, 타지마할까지 백 곳이 넘는 동네를 돌려 보고, 시각과 계절을 바꾸고, 그림이나 영상으로 저장할 수 있어요.

- 하루 보기: 해가 뜨고 지는 동안 자동차와 열차, 배, 사람이 움직여요. 소나기, 무지개, 불꽃놀이, 봄 나비, 여름밤 반딧불, 가을밤 보름달과 기러기, 겨울밤 순록 썰매와 북쪽 도시의 오로라도 만날 수 있어요.
- 골목 걷기: 모형 속 길에 내려가 눈높이로 걸어요.
- 건물을 누르면 이름을 보고, 깃발을 꽂고, 오려 붙이는 도안을 A4 한 장으로 받아요.
- 마린시티는 건물 여덟 채와 바닥판을 담은 미니도시 키트(베타)를 PDF 로 받아요.
- 동네 맞히기, 동네 찾기, 종이 바꾸기, 이름표, 숨은 고양이 찾기, 링크로 보내기가 있어요.

https://slab.brainchild.studio

- 건물 모양과 길, 물, 풀밭은 OpenStreetMap 자료예요. 높이 자료가 없는 건물은 크기로 어림했고, 낮은 집이 많은 동네는 잘 보이도록 높이를 키웠어요. 동네마다 화면 안내에 밝혀 두었어요.
- 그림자의 방향은 실제 방위와 달라요.

## 돌려 보기

```bash
pnpm install
pnpm dev      # 화면
pnpm test     # 테스트
pnpm build    # 타입 검사와 빌드
pnpm data     # data/raw 에서 public/data 다시 만들기
pnpm thumbs   # 동네 고르는 판의 작은 그림 다시 찍기(먼저 pnpm build)
pnpm og       # 링크 미리보기 그림 다시 찍기(먼저 pnpm build)
pnpm font     # 글꼴을 처음 받을 글자와 나머지로 나누기(새 문구에 드문 글자가 있어 테스트가 실패할 때, uv 필요)
```

## 라이선스

| 무엇 | 라이선스 |
|---|---|
| 코드 | [MIT](LICENSE) |
| 지도 자료 (`data/raw/`, `public/data/`) | [ODbL 1.0](data/LICENSE.md), © OpenStreetMap contributors |
| 글꼴 (`src/fonts/SlabSans.woff2`, Pretendard 1.309 의 글자 수를 줄이고 이름을 바꾼 것) | [SIL OFL 1.1](src/fonts/OFL.txt), © Kil Hyung-jin |
