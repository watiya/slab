# Slab

실제 지도로 만든 종이 동네 모형. 북촌, 여의도, 마린시티를 돌려 보고, 시각과 계절을 바꾸고, 그림으로 저장할 수 있어요.

https://slab.brainchild.studio

- 건물 모양과 길, 물, 풀밭은 OpenStreetMap 자료예요. 높이 자료가 없는 건물은 크기로 어림했고, 북촌과 여의도는 잘 보이도록 높이를 키웠어요.
- 그림자의 방향은 실제 방위와 달라요.

## 돌려 보기

```bash
pnpm install
pnpm dev      # 화면
pnpm test     # 테스트
pnpm build    # 타입 검사와 빌드
pnpm data     # data/raw 에서 public/data 다시 만들기
```

## 라이선스

| 무엇 | 라이선스 |
|---|---|
| 코드 | [MIT](LICENSE) |
| 지도 자료 (`data/raw/`, `public/data/`) | [ODbL 1.0](data/LICENSE.md), © OpenStreetMap contributors |
| 글꼴 (`src/fonts/SlabSans.woff2`, Pretendard 1.309 의 글자 수를 줄이고 이름을 바꾼 것) | [SIL OFL 1.1](src/fonts/OFL.txt), © Kil Hyung-jin |
