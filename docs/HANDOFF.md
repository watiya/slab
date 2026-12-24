# Slab 인계 (옛 임시 이름 종이 동네)

2026-12-24. 시험판 완성. 공개 레포 `watiya/slab`(12-24 공개). **https://slab.brainchild.studio 에 배포함**(Vercel 프로젝트 `slab`, 다시 올리기: `vercel deploy --prod --scope brainchild-projects`). 스튜디오 공방 2층에 소품으로 둠(12-24).

## 되는 것

- 북촌, 여의도, 마린시티 종이 모형. 돌리기, 확대, 시각(빛과 창 불빛), 네 계절, 「그림 저장」(PC 2880x1512, 폰 1872x2880 PNG)
- 설계 `docs/DESIGN.md`, 자료 `pnpm data`(`data/raw` 의 OpenStreetMap → `public/data`), 모형 `src/model.ts`, 빛 `src/light.ts`, 동네별 색과 첫 각도 `src/towns.ts`
- 동네를 더하려면: OSM 원본을 `data/raw/<id>.json` 으로 받고 `scripts/build-data.mjs` 의 `TOWNS` 와 `src/towns.ts` 에 더한다.

## 알아 둘 것

- 북촌은 높이 자료가 2,065채 중 97채뿐이라 크기로 어림했다(화면에 밝힘). 모형으로 잘 보이게 북촌은 1.55배, 여의도는 1.12배로 키웠다(두 동네 화면 안내에 밝힘, 마린시티는 안 키움).
- 해는 실제 방위가 아니라 첫 각도 기준으로 뜨고 진다.
- 공개 지도 서버(Overpass)는 502, 504 로 자주 막혔다. 주소 검색을 붙이려면 이 서버에 기대면 안 된다.
- 글꼴 `SlabSans.woff2` 는 Pretendard(OFL) 를 한글 2,350자로 줄인 것이다. Pretendard 가 예약된 글꼴 이름이라 줄인 판은 이름을 바꿨다.

## 물어볼 것

1. (끝) 레포 공개. 라이선스 표기(MIT, ODbL, OFL)와 README, `CLAUDE.md` 정리는 12-24 끝. 전체 기록에 비밀값·개인 경로는 없음(옛 커밋의 `CLAUDE.md` 폴더 줄 하나뿐). 이름은 12-24 Slab 으로 정함(흙판을 잘라 세우는 도자기 기법, 스튜디오 이름 결). 상표는 확인 안 함
2. 다음 단계: 주소 검색 또는 정해 둔 동네 늘리기

## 남은 확인

- 실제 폰과 사파리에서 속도와 그림 저장
