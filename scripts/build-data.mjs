// OpenStreetMap 원본(data/raw)을 동네 모형 자료(public/data)로. 좌표는 동네 가운데가 0, 동쪽 +x, 북쪽 +y, 10cm 단위 정수
import { readFileSync, writeFileSync } from 'node:fs'
import pc from 'polygon-clipping'

// tower: 층층이 좁아지는 탑의 자리(m)와 한 층 높이. 이 안의 조각은 한 채로 칠한다
// eiffel: 비스듬한 다리로 된 탑의 가운데(m). 자료의 조각은 곧은 기둥이 되므로 빼고 색지를 층층이 쌓아 만든다
// sails: 오페라하우스. 자료에는 바닥 모양만 있어 낮은 받침으로 두고 돛 지붕을 따로 접는다
// turns: 옆선을 돌려 접는 탑 [가운데(m), 자료에서 뺄 반지름, 이름, 옆선 [반지름, 높이, 색], 기운 탑이면 1m 오를 때 [동쪽, 북쪽]으로 밀리는 거리]
// rock: 바위 언덕의 둘레(m)와 높이. 그 위의 건물은 그만큼 올린다
// isle: 닫힌 섬 하나만 있는 바다. 판을 물로 채우고 섬을 남긴다
// squat: 겉테두리에 탑 꼭대기 높이가 적힌 건물 [이름, 고칠 높이(m)]
// steps: 바위 언덕 아래에 층층이 두를 낮은 턱 [높이, 둘레] 들. 낮은 것부터
// greek: 돌기둥 신전으로 세울 건물 [이름, 높이(m)]. 잘게 나눠 그린 기둥 조각은 뺀다
// bamboo: 타이베이 101 의 가운데(m). 자료는 곧은 기둥이라 빼고 위로 벌어지는 마디 여덟을 쌓는다
// wheels: 대관람차. 가운데(m), 바퀴가 놓인 방향(도), 반지름, 굴대 높이(m). 자료에는 바닥 자리만 있다
// terrace: 이 높이(m)까지의 부분은 지붕을 올리지 않는 흰 돌 기단으로 둔다
// marble: 부분 조각을 한 가지 흰 색지로 접을 자리 [x, y, 반지름](m)
// mills: 풍차 날개가 보는 쪽(나침반 도)과 작은 풍차 이름. 자료의 man_made=windmill 자리에 몸통을 돌려 접고 날개를 단다
// stone: 절 마당의 돌탑 [x, y, 바닥 반폭, 층수, 높이]. 목탑과 같은 방법으로 쌓되 한 가지 돌색이다
// halls: 지붕이 두 겹인 큰 전각 { 이름: 높이(m) }. 넓은 아랫지붕 위에 좁은 윗지붕을 얹는다
// keep: 일본 성의 천수각 [가운데(m), 뺄 반지름, 이름]. 돌 받침 위에 맞배지붕 다섯 층을 엇갈려 쌓는다
// low: 높이 자료가 없는 건물을 이보다 높게 어림하지 않는다(m). 단층집 마을에
// clip: 판 끝에 걸려도 빼지 않고 잘라서 세울 건물의 이름
// hangs: 현수교. 두 기둥 자리(m), 반폭, 기둥 높이, 바깥 줄 길이, 돌 기둥이면 1. 자료에는 다리 바닥만 있다
// arch: 하버브리지 아치. 시작과 끝(m), 반폭, 꼭대기 높이(m). 자료에는 다리 바닥만 있다
// tile: 자료에 지붕 모양이 없을 때 기와 맞배지붕을 씌울 건물. 수원은 행궁과 성곽 건물에만
const PALACE = /^(신풍루|북군영|집사청|남군영|서리청|비장청|외정리소|유여택|복내당|장락당|봉수당|경룡관|낙남헌|화령전|풍화당|중앙문|좌익문|서장대|여민각|성신사|한옥기술전시관|수원전통문화관)$/
const HALL = /(전|당|각|루|문|궁|헌)$/ // 궁궐 건물 이름
const TOWNS = [
  { id: 'bukchon', name: '북촌', lat: 37.5815, lon: 126.9845, half: 450, tile: (b) => b.height < 7 && b.a < 260 },
  { id: 'yeouido', name: '여의도', lat: 37.5272, lon: 126.9318, half: 650 },
  { id: 'jamsil', name: '잠실', lat: 37.5115, lon: 127.101, half: 650, lake: true, tower: { r: [[88, 60], [210, 60], [210, 180], [88, 180]], floor: 520 / 123 } },
  { id: 'gwanghwamun', name: '광화문', lat: 37.5745, lon: 126.977, half: 600, tile: (b) => HALL.test(b.t.name) || /yes/.test(b.t.historic) || b.t.building === 'gatehouse' || (b.height < 6 && b.a < 150) },
  { id: 'jeongdong', name: '정동', lat: 37.5655, lon: 126.976, half: 500, tile: (b) => HALL.test(b.t.name) },
  { id: 'ddp', name: '동대문', lat: 37.5668, lon: 127.0095, half: 500, tile: (b) => /city_gate|castle/.test(b.t.historic) },
  { id: 'coex', name: '삼성동', lat: 37.512, lon: 127.059, half: 600, tile: (b) => /봉은사|정자각|비각/.test(b.t.name) },
  { id: 'gangnam', name: '강남역', lat: 37.4979, lon: 127.0276, half: 500 },
  { id: 'songdo', name: '송도', lat: 37.3925, lon: 126.6385, half: 650 },
  { id: 'gwanggyo', name: '광교', lat: 37.2835, lon: 127.062, half: 700, lake: true },
  { id: 'ilsan', name: '일산', lat: 37.658, lon: 126.768, half: 700, lake: true },
  { id: 'pangyo', name: '판교', lat: 37.395, lon: 127.111, half: 600, lake: true },
  { id: 'suwon', name: '수원 행궁동', lat: 37.283, lon: 127.015, half: 550, tile: (b) => PALACE.test(b.t.name) || /castle|city_gate|yes/.test(b.t.historic) || b.palace },
  { id: 'jeonju', name: '전주 한옥마을', lat: 35.815, lon: 127.153, half: 450, tile: (b) => b.height < 7 && b.a < 260 },
  { id: 'marine', name: '마린시티', lat: 35.1565, lon: 129.144, half: 600 },
  { id: 'gwangalli', name: '광안리', lat: 35.1485, lon: 129.1239, half: 700, hangs: [[249, -506, 563, -110, 13, 117, 200, 0]] },
  { id: 'centum', name: '센텀시티', lat: 35.17, lon: 129.131, half: 650, lake: true },
  { id: 'jeju', name: '제주', lat: 33.5165, lon: 126.523, half: 550, tile: (b) => /관아|관덕정/.test(b.t.name) },
  { id: 'worldcup', name: '상암', lat: 37.568, lon: 126.8975, half: 600, lake: true },
  { id: 'yeosu', name: '여수', lat: 34.74, lon: 127.739, half: 550 },
  { id: 'daegu', name: '대구 동성로', lat: 35.869, lon: 128.594, half: 500 },
  { id: 'myeongdong', name: '명동', lat: 37.562, lon: 126.985, half: 500, tile: (b) => /환구단/.test(b.t.name) },
  { id: 'hongdae', name: '홍대', lat: 37.5555, lon: 126.9235, half: 500 },
  { id: 'cheongna', name: '청라', lat: 37.533, lon: 126.635, half: 700, lake: true },
  { id: 'ulsan', name: '울산 태화강', lat: 35.547, lon: 129.3, half: 650, lake: true, tile: (b) => /태화루|남산루/.test(b.t.name) },
  { id: 'ikseon', name: '익선동', lat: 37.572, lon: 126.989, half: 450, tile: (b) => (b.height < 7 && b.a < 260) || /정전|영녕전|운현궁$|외대문|팔각정|삼일문/.test(b.t.name) },
  { id: 'gamcheon', name: '감천', lat: 35.0975, lon: 129.0105, half: 400 },
  { id: 'daereung', name: '경주 대릉원', lat: 35.8385, lon: 129.211, half: 500, tile: (b) => b.height < 7 && b.a < 260 },
  { id: 'gangneung', name: '강릉 경포', lat: 37.795, lon: 128.908, half: 650, lake: true },
  { id: 'seongsu', name: '성수동', lat: 37.5445, lon: 127.056, half: 550 },
  { id: 'dongtan', name: '동탄 호수공원', lat: 37.17, lon: 127.108, half: 650, lake: true },
  { id: 'banpo', name: '반포 한강공원', lat: 37.511, lon: 126.996, half: 600 },
  { id: 'sejong', name: '세종 호수공원', lat: 36.5, lon: 127.268, half: 750, lake: true },
  { id: 'seogwipo', name: '서귀포항', lat: 33.243, lon: 126.561, half: 600 },
  { id: 'misa', name: '하남 미사', lat: 37.565, lon: 127.19, half: 700 },
  { id: 'bukhang', name: '부산 북항', lat: 35.113, lon: 129.043, half: 600 },
  { id: 'seonyudo', name: '선유도', lat: 37.543, lon: 126.899, half: 650 },
  { id: 'nodeul', name: '노들섬', lat: 37.517, lon: 126.959, half: 650 },
  { id: 'pohang', name: '포항 영일대', lat: 36.056, lon: 129.378, half: 600 },
  { id: 'shibuya', name: '도쿄 시부야', lat: 35.659, lon: 139.7005, half: 500 },
  { id: 'eiffel', name: '파리', lat: 48.858, lon: 2.295, half: 650, eiffel: [-36.8, 29] },
  { id: 'manhattan', name: '뉴욕', lat: 40.7065, lon: -74.0105, half: 650 },
  { id: 'venice', name: '베네치아', lat: 45.437, lon: 12.335, half: 450, tile: (b) => b.a < 500 },
  { id: 'fukuoka', name: '후쿠오카', lat: 33.593, lon: 130.3515, half: 650 },
  { id: 'singapore', name: '싱가포르', lat: 1.284, lon: 103.85745, half: 700, wheels: [[631, 605, 38, 75, 90]] },
  { id: 'london', name: '런던', lat: 51.506, lon: -0.079, half: 600 },
  { id: 'amsterdam', name: '암스테르담', lat: 52.37, lon: 4.888, half: 550 },
  { id: 'hongkong', name: '홍콩', lat: 22.283, lon: 114.158, half: 600, wheels: [[389, 260, 110, 28, 32]] },
  { id: 'osaka', name: '오사카', lat: 34.6687, lon: 135.5015, half: 450 },
  { id: 'prague', name: '프라하', lat: 50.087, lon: 14.415, half: 600, tile: (b) => b.a < 900 },
  { id: 'kyoto', name: '교토', lat: 35.0005, lon: 135.7755, half: 400, tile: (b) => b.height < 9 && b.a < 300 },
  { id: 'sf', name: '샌프란시스코', lat: 37.7955, lon: -122.399, half: 600 },
  { id: 'changdeok', name: '창덕궁', lat: 37.579, lon: 126.995, half: 450, tile: (b) => (b.height < 7 && b.a < 260) || HALL.test(b.t.name) || /행각/.test(b.t.name) },
  { id: 'olympic', name: '올림픽공원', lat: 37.52, lon: 127.119, half: 700, lake: true },
  { id: 'chicago', name: '시카고', lat: 41.8835, lon: -87.632, half: 600 },
  { id: 'tokyo', name: '도쿄역', lat: 35.6805, lon: 139.7655, half: 600, lake: true },
  { id: 'seoulstation', name: '서울역', lat: 37.5555, lon: 126.972, half: 600, tile: (b) => /숭례문/.test(b.t.name) },
  { id: 'konkuk', name: '건대입구', lat: 37.5395, lon: 127.0705, half: 600, lake: true },
  { id: 'sydney', name: '시드니', lat: -33.8562, lon: 151.2125, half: 650, sails: true, arch: [-285, 210, -54, 657, 15, 134] },
  { id: 'barcelona', name: '바르셀로나', lat: 41.39465, lon: 2.164, half: 450 },
  { id: 'rome', name: '로마', lat: 41.8905, lon: 12.4915, half: 550, tile: (b) => b.a < 900 },
  { id: 'sindorim', name: '신도림', lat: 37.5085, lon: 126.8895, half: 600 },
  { id: 'istanbul', name: '이스탄불', lat: 41.0075, lon: 28.9775, half: 550, tile: (b) => b.a < 500 && !/mosque|mausoleum/.test(b.t.building) },
  { id: 'taipei', name: '타이베이', lat: 25.0345, lon: 121.5645, half: 600, bamboo: [31, -92.7] },
  { id: 'haeundae', name: '해운대', lat: 35.1605, lon: 129.16375, half: 600 },
  { id: 'dubai', name: '두바이', lat: 25.1965, lon: 55.2755, half: 650, clip: /^دبي مول$/ },
  { id: 'nampo', name: '남포동', lat: 35.0985, lon: 129.0305, half: 550 },
  { id: 'timessquare', name: '타임스스퀘어', lat: 40.757, lon: -73.986, half: 550 },
  { id: 'hahoe', name: '하회마을', lat: 36.5384, lon: 128.5174, half: 420, tile: (b) => b.a < 400, low: 5.4 },
  { id: 'copenhagen', name: '코펜하겐', lat: 55.6805, lon: 12.589, half: 550, tile: (b) => b.a < 900 && !/church/.test(b.t.building) },
  { id: 'naksan', name: '낙산', lat: 37.5805, lon: 127.0075, half: 450, tile: (b) => /historic|yes/.test(b.t.historic) },
  { id: 'kualalumpur', name: '쿠알라룸푸르', lat: 3.15705, lon: 101.7125, half: 540, lake: true },
  { id: 'lisbon', name: '리스본', lat: 38.7103, lon: -9.1365, half: 470, tile: (b) => b.a < 1200 },
  { id: 'magok', name: '마곡', lat: 37.5675, lon: 126.8297, half: 540, lake: true },
  { id: 'budapest', name: '부다페스트', lat: 47.503, lon: 19.0405, half: 780, hangs: [[144, -475, 339, -419, 7, 48, 88, 1]], tile: (b) => b.a < 1500 },
  { id: 'itaewon', name: '이태원', lat: 37.5355, lon: 126.9945, half: 400 },
  { id: 'gyochon', name: '경주 교촌마을', lat: 35.83126, lon: 129.2171, half: 400, low: 5, walk: [93, -258, -188, '월정교'], tile: (b) => b.a < 900 },
  { id: 'suseong', name: '대구 수성못', lat: 35.8273, lon: 128.6181, half: 440, lake: true },
  { id: 'sinchon', name: '신촌', lat: 37.5585, lon: 126.938, half: 500 },
  { id: 'apgujeong', name: '압구정로데오', lat: 37.527, lon: 127.0385, half: 550 },
  { id: 'florence', name: '피렌체', lat: 43.7709, lon: 11.255, half: 500, tile: (b) => b.a < 2600 },
  { id: 'stockholm', name: '스톡홀름', lat: 59.3255, lon: 18.0705, half: 550, tile: (b) => b.a < 900 },
  { id: 'bangkok', name: '방콕', lat: 13.7505, lon: 100.4915, half: 600, tile: (b) => b.a < 1500 },
  { id: 'athens', name: '아테네', lat: 37.9718, lon: 23.7262, half: 550, tile: (b) => b.a < 420, rock: [42, [[-130,10],[-111,20],[-90,31],[-54,44],[-24,54],[4,57],[50,54],[77,42],[100,30],[118,24],[142,13],[162,8],[172,-20],[188,-55],[170,-62],[125,-68],[66,-77],[28,-80],[-17,-69],[-49,-58],[-98,-41],[-121,-38],[-122,-26],[-142,-8]]], greek: [['Παρθενών', 21], ['Ναός Ηφαίστου', 14], ['Ερέχθειο', 14], ['Στοά του Αττάλου', 14]] },
  { id: 'toronto', name: '토론토', lat: 43.6425, lon: -79.3865, half: 600, turns: [[-47, 10, 34, 'CN Tower', [[27, 0, '#efe4d0'], [15, 60, '#efe4d0'], [10, 170, '#efe4d0'], [8, 328, '#d9d4c6'], [20, 334, '#7fa9bb'], [23.5, 341, '#f6efe0'], [23.5, 352, '#7fa9bb'], [19, 361, '#f6efe0'], [15, 370, '#efe4d0'], [7, 373, '#efe4d0'], [5.5, 440, '#d9d4c6'], [11.5, 445, '#7fa9bb'], [11.5, 452, '#f6efe0'], [5, 458, '#d2554a'], [3, 463, '#f6efe0'], [2.4, 505, '#d2554a'], [0, 553, '#d2554a']]]] },
  { id: 'shanghai', name: '상하이', lat: 31.2385, lon: 121.4995, half: 650, turns: [[-403, 378, 45, '东方明珠电视塔', [[14, 0, '#efe6da'], [11, 60, '#efe6da'], ...ball(93, 25, 9, '#c8506a', '#efe6da'), ...ball(272, 22.5, 8, '#c8506a', '#efe6da'), [6, 325, '#efe6da'], ...ball(347, 9, 4, '#c8506a', '#efe6da'), [2.4, 410, '#c8506a'], [0, 468, '#c8506a']]], ...[[-411, 388], [-393, 379], [-406, 367]].map(([x, y]) => [x, y, 1, '', [[5, 0, '#efe6da'], [5, 262, '#efe6da']]])] },
  { id: 'expo', name: '대전 엑스포', lat: 36.3754, lon: 127.3877, half: 520, turns: [[22, 132, 1, '한빛탑', [[11, 0, '#f6efe0'], [6, 12, '#f6efe0'], [4.6, 34, '#f6efe0'], [14, 37, '#5e9cc0'], [15, 41, '#f6efe0'], [13, 45, '#5e9cc0'], [5, 48, '#f6efe0'], [2.6, 72, '#e2695a'], [0, 98, '#e2695a']]]] },
  { id: 'louvre', name: '루브르', lat: 48.861, lon: 2.3355, half: 520 },
  { id: 'giza', name: '기자', lat: 29.97596, lon: 31.13188, half: 620, turns: [[519, -135, 0, '', [[6, 0, '#e2b878'], [6, 9, '#e2b878'], [8, 10, '#d3a25c'], [8, 13, '#e2b878'], [5.5, 20, '#d3a25c'], [0, 21, '#e2b878']]]] },
  { id: 'brooklyn', name: '브루클린 브리지', lat: 40.7063, lon: -73.9955, half: 600, hangs: [[97, -244, -240, 108, 13, 84, 285, 1], [318, 357, 492, -57, 18, 102, 221, 0]] },
  { id: 'yongsan', name: '용산', lat: 37.529, lon: 126.966, half: 600 },
  { id: 'vancouver', name: '밴쿠버', lat: 49.2885, lon: -123.1165, half: 600 },
  { id: 'vienna', name: '빈', lat: 48.2083, lon: 16.3705, half: 500 },
  { id: 'munich', name: '뮌헨', lat: 48.1374, lon: 11.5755, half: 480 },
  { id: 'berlin', name: '베를린', lat: 52.52, lon: 13.405, half: 560, turns: [[297, 89, 18, '', [[15, 0, '#f2ece0'], [8, 16, '#f2ece0'], [5, 200, '#f2ece0'], ...ball(214, 16, 5, '#9fb2bf', '#f2ece0'), [3, 250, '#d9604a'], [2, 300, '#f2ece0'], [0, 368, '#d9604a']]]] },
  { id: 'moscow', name: '모스크바', lat: 55.7535, lon: 37.62, half: 560,
    // 성 바실리 대성당의 양파 지붕: [동, 북, 반지름, 밑, 꼭대기]. 지도에는 50cm 원판을 쌓아 그려 놓아 하나로 묶어 접는다
    bulbs: [[179.5, -120, 4.6, 29, 43], [186.5, -100, 4.8, 27, 41], [198.5, -125.5, 4.8, 27, 41], [205.5, -106, 4.8, 27, 41], [181, -110, 3.1, 21, 30], [188, -123.5, 3.1, 21, 30], [196.5, -102, 3.1, 21, 30], [203, -115.5, 3.1, 21, 30], [191.8, -113, 2.3, 56, 65]] },
  { id: 'hawaii', name: '하와이 와이키키', lat: 21.277, lon: -157.828, half: 620 },
  { id: 'macau', name: '마카오', lat: 22.1975, lon: 113.5409, half: 480 },
  { id: 'dubrovnik', name: '두브로브니크', lat: 42.641, lon: 18.1085, half: 430, tile: () => true },
  { id: 'hanoi', name: '하노이', lat: 21.0299, lon: 105.8522, half: 430, lake: true },
  { id: 'edinburgh', name: '에든버러', lat: 55.9495, lon: -3.197, half: 500, rock: [36, [[-154,-60],[-206,-30],[-245,-25],[-305,0],[-344,-6],[-356,-50],[-360,-93],[-332,-139],[-300,-169],[-250,-190],[-204,-196],[-149,-192],[-122,-180],[-118,-150],[-122,-120],[-128,-90]]] },
  { id: 'sevilla', name: '세비야', lat: 37.3858, lon: -5.9931, half: 480 },
  { id: 'milan', name: '밀라노', lat: 45.4642, lon: 9.19, half: 440 },
  { id: 'washington', name: '워싱턴', lat: 38.8895, lon: -77.0353, half: 900 },
  { id: 'zurich', name: '취리히', lat: 47.3717, lon: 8.5423, half: 450, tile: (b) => b.a < 900 },
  { id: 'osakajo', name: '오사카성', lat: 34.6873, lon: 135.5262, half: 500, lake: true, keep: [-34, 4, 34, '천수각'], tile: (b) => b.a < 700 },
  { id: 'seattle', name: '시애틀', lat: 47.6195, lon: -122.3480, half: 500, turns: [[-98, 112, 24, 'Space Needle', [[21, 0, '#f6efe0'], [21, 9, '#d9d4c6'], [11, 10, '#f6efe0'], [6.5, 60, '#f6efe0'], [5, 100, '#f6efe0'], [7, 135, '#f6efe0'], [13, 149, '#f6efe0'], [24, 154, '#5e9cc0'], [24, 158, '#e07a4e'], [15, 165, '#f6efe0'], [9, 171, '#5e9cc0'], [8, 174, '#f6efe0'], [2, 178, '#e07a4e'], [0, 200, '#e07a4e']]]] },
  { id: 'salzburg', name: '잘츠부르크', lat: 47.79819, lon: 13.0465, half: 450, tile: (b) => b.a < 900, rock: [58, [[-30,-345],[0,-310],[60,-290],[120,-268],[178,-260],[206,-253],[230,-281],[238,-326],[182,-352],[146,-377],[91,-405],[50,-412],[8,-400]]] },
  { id: 'porto', name: '포르투', lat: 41.1405, lon: -8.612, half: 430, tile: (b) => b.a < 900, arch: [193, 24, 235, -150, 5, 52] },
  { id: 'helsinki', name: '헬싱키', lat: 60.169, lon: 24.956, half: 500, tile: (b) => b.a < 60 },
  { id: 'krakow', name: '크라쿠프', lat: 50.0602, lon: 19.9378, half: 350, tile: (b) => b.a < 1500 },
  { id: 'kiyomizu', name: '기요미즈데라', lat: 34.995, lon: 135.7836, half: 300, tile: (b) => b.a < 1500 },
  { id: 'beijing', name: '베이징 자금성', lat: 39.9163, lon: 116.3908, half: 600, lake: true, terrace: 9, tile: () => true },
  { id: 'taj', name: '타지마할', lat: 27.17355, lon: 78.0421, half: 330, lake: true, marble: [-1, 165, 80], bulbs: [[-1, 165, 17, 41, 74], [-20, 146, 5.2, 30, 45], [18, 146, 5.2, 30, 45], [-20, 184, 5.2, 30, 45], [18, 184, 5.2, 30, 45]] },
  { id: 'montmichel', name: '몽생미셸', lat: 48.63597, lon: -1.5114, half: 230, isle: true, squat: ['Église abbatiale', 13], rock: [56, [[-68,-22],[-66,-44],[-40,-47],[-10,-44],[9,-38],[34,-26],[46,-5],[47,11],[39,26],[32,40],[-3,34],[-35,30],[-44,29],[-57,-2]].map(([x, y]) => [x, y + 14])], steps: [[14, [[-105,-6],[-100,-41],[-70,-66],[-20,-74],[30,-71],[75,-56],[102,-26],[108,14],[95,49],[60,74],[20,84],[-30,76],[-70,59],[-98,34]]], [34, [[-88,-6],[-84,-36],[-58,-50],[-20,-56],[20,-50],[55,-31],[73,-6],[76,24],[63,49],[40,66],[0,62],[-40,54],[-62,44],[-82,29]]]], tile: () => true },
  { id: 'notredame', name: '노트르담', lat: 48.85306, lon: 2.3493, half: 340, lake: false },
  { id: 'himeji', name: '히메지성', lat: 34.8389, lon: 134.6936, half: 380, lake: true, keep: [39, 49, 34, '천수각'], tile: (b) => b.a < 900 },
  { id: 'bulguksa', name: '경주 불국사', lat: 35.7899, lon: 129.33192, half: 125, low: 5, stone: [[5, 7, 2.7, 3, 10.75], [27, 10, 3, 2, 10.29]], tile: () => true },
  { id: 'zaanse', name: '잔세스칸스', lat: 52.47458, lon: 4.8177, half: 300, lake: true, mills: [215, /Hadel|Weidemolen|Windhond/], tile: () => true },
  { id: 'stpetersburg', name: '상트페테르부르크', lat: 59.93982, lon: 30.31646, half: 320, clip: /дворец|штаб/i },
  { id: 'riga', name: '리가', lat: 56.949, lon: 24.1068, half: 390, tile: (b) => b.a < 700 },
  { id: 'nara', name: '나라 도다이지', lat: 34.6885, lon: 135.8398, half: 400, lake: true, low: 7, stone: [], halls: { 大仏殿: 48.7, 南大門: 25, 中門: 16 }, tile: (b) => b.a < 3500 },
  { id: 'tongdosa', name: '양산 통도사', lat: 35.48789, lon: 129.06469, half: 200, low: 6, stone: [], tile: () => true },
  { id: 'neuschwanstein', name: '노이슈반슈타인', lat: 47.5576, lon: 10.74953, half: 185, rock: [16, [[-88,-22],[-70,-50],[-20,-62],[45,-48],[78,-14],[82,24],[52,40],[-10,32],[-62,14]]] },
  { id: 'tallinn', name: '탈린', lat: 59.4375, lon: 24.7454, half: 420, tile: (b) => b.a < 700 },
  { id: 'bruges', name: '브뤼헤', lat: 51.2085, lon: 3.225, half: 420, tile: (b) => b.a < 700 },
  { id: 'angkor', name: '앙코르와트', lat: 13.4125, lon: 103.86615, half: 300, lake: true, low: 5, marble: [77, -4, 170] },
  { id: 'pisa', name: '피사', lat: 43.7232, lon: 10.3954, half: 235, low: 14, tile: (b) => b.height > 3, turns: [[99, -21, 12, 'Torre di Pisa', [[8.2, 0, '#fffaf0'], [7.8, 10.6, '#fffaf0'], [8.4, 11.0, '#fffaf0'], [8.4, 11.8, '#d8c7a4'], [7.1, 11.9, '#d8c7a4'], [7.1, 16.9, '#fffaf0'], [8.4, 17.1, '#fffaf0'], [8.4, 17.9, '#d8c7a4'], [7.1, 18.0, '#d8c7a4'], [7.1, 23.0, '#fffaf0'], [8.4, 23.2, '#fffaf0'], [8.4, 24.0, '#d8c7a4'], [7.1, 24.1, '#d8c7a4'], [7.1, 29.1, '#fffaf0'], [8.4, 29.3, '#fffaf0'], [8.4, 30.1, '#d8c7a4'], [7.1, 30.2, '#d8c7a4'], [7.1, 35.2, '#fffaf0'], [8.4, 35.4, '#fffaf0'], [8.4, 36.2, '#d8c7a4'], [7.1, 36.3, '#d8c7a4'], [7.1, 41.3, '#fffaf0'], [8.4, 41.5, '#fffaf0'], [8.4, 42.3, '#d8c7a4'], [7.1, 42.4, '#d8c7a4'], [7.1, 47.4, '#fffaf0'], [8.4, 47.6, '#fffaf0'], [8.4, 48.4, '#fffaf0'], [6, 48.5, '#d8c7a4'], [6, 54.6, '#fffaf0'], [6.6, 54.8, '#fffaf0'], [6.6, 56, '#fffaf0'], [0, 56.1, '#fffaf0']], [0.008, -0.07]]] },
  { id: 'blue', name: '청와대', lat: 37.58515, lon: 126.97605, half: 290, low: 7, stone: [], tile: (b) => b.a < 3500 && b.height < 22 },
  { id: 'shirakawa', name: '시라카와고', lat: 36.2575, lon: 136.9065, half: 330, low: 8, stone: [], paddy: true, tile: () => true },
  { id: 'rothenburg', name: '로텐부르크', lat: 49.3775, lon: 10.179, half: 360, tile: (b) => b.a < 1500 },
  { id: 'chichen', name: '치첸이트사', lat: 20.684, lon: -88.5686, half: 300, low: 6, castle: [-4.3, -111.9, 55, -24] },
  { id: 'stonehenge', name: '스톤헨지', lat: 51.1789, lon: -1.8262, half: 90, henge: [-0.5, -5.5] },
  { id: 'haeinsa', name: '합천 해인사', lat: 35.801, lon: 128.0981, half: 210, low: 6, stone: [], woods: 11, tile: () => true },
  { id: 'hallstatt', name: '할슈타트', lat: 47.5622, lon: 13.6493, half: 240, low: 7, tile: () => true },
  { id: 'delft', name: '델프트', lat: 52.0116, lon: 4.3573, half: 380, tile: (b) => b.a < 700 },
  { id: 'mdina', name: '임디나', lat: 35.886, lon: 14.403, half: 290, tile: () => false },
  { id: 'rhodes', name: '로도스', lat: 36.445, lon: 28.225, half: 390, tile: (b) => b.a < 60 },
  { id: 'krumlov', name: '체스키크룸로프', lat: 48.8108, lon: 14.3152, half: 330, tile: (b) => b.a < 1500 },
  { id: 'colmar', name: '콜마르', lat: 48.0755, lon: 7.3575, half: 335, tile: (b) => b.a < 900 },
  { id: 'burano', name: '부라노', lat: 45.4853, lon: 12.417, half: 310, low: 6, tile: () => true },
]
// 이름표를 세울 곳. 「보일 이름=자료의 이름」이고 ? 는 빈칸
const MARKS = {
  bukchon: '정독도서관 국립현대미술관 헌법재판소=헌법재판소?본관 창덕궁 북촌한옥청',
  yeouido: '파크원=파크원?타워1 IFC=Three?IFC 여의도공원 마포대교 한강공원=여의도한강공원',
  jamsil: '롯데월드타워 롯데월드 송파구청 석촌호수',
  gwanghwamun: '근정전 광화문 교보빌딩=교보생명빌딩 서울역사박물관 세종문화회관=세종문화회관?대극장 정부서울청사',
  jeongdong: '중화전 서울광장 서울시청=서울특별시청 시립미술관=서울시립미술관 성공회성당=서울성공회교회당 대한문 롯데호텔=롯데호텔서울',
  ddp: '흥인지문 두산타워 평화시장 굿모닝시티 DDP=동대문디자인플라자',
  coex: '코엑스 트레이드타워 봉은사=봉은사?대웅전 도심공항=도심공항타워 아셈타워',
  gangnam: '국기원 삼성서초사옥=삼성전자서초사옥 GT타워 과학기술회관=한국과학기술회관',
  worldcup: '월드컵경기장=서울월드컵경기장 평화의공원 매봉산 농수산물시장=마포농수산물시장',
  songdo: '센트럴파크=송도?센트럴파크 트라이볼 G타워 포스코타워=포스코타워-송도 송도컨벤시아',
  suwon: '서장대 신풍루 화령전 화성박물관=수원화성박물관',
  gwanggyo: '원천저수지 신대저수지 광교호수공원 갤러리아=갤러리아백화점 전망대=프라이부르크?전망대',
  ilsan: '호수공원=일산호수공원 아람누리=아람음악당 정발산=정발산공원 웨스턴돔 MBC=MBC드림센터',
  pangyo: '화랑공원 카카오=카카오?판교아지트 엔씨소프트=엔씨소프트R&D센터 알파돔타워 크래프톤타워',
  jeonju: '경기전=경기전?정전 전동성당 오목대 학인당',
  marine: '파크하얏트=Park?Hyatt?Hotel?Busan 제니스=위브더제니스 아이파크=해운대아이파크아파트 한화리조트',
  gwangalli: '광안대교 광안리해수욕장',
  centum: '신세계=Shinsegae 벡스코=벡스코?제1전시장 나루공원=APEC?나루공원 KNN=KNN타워 시립미술관=부산시립미술관',
  jeju: '관덕정=제주목관아?관덕정 망경루=제주목관아?망경루 해변공연장=탑동?해변?공연장',
  yeosu: '이순신광장 해양공원=여수해양공원',
  daegu: '동아백화점 경상감영공원 중앙공원=2.28?기념?중앙공원 약령시박물관=약령시한의학박물관',
  myeongdong: '명동성당=명동대성당?본당 롯데백화점 우리은행=우리은행?본점 화폐박물관=한국은행?화폐박물관 신세계백화점=신세계백화점?본점?더?헤리티지',
  hongdae: '홍익대학교=홍문관 숲길공원=경의선숲길공원 와우공원=와우근린공원 L7홍대=롯데호텔?L7홍대',
  cheongna: '호수공원=청라호수공원 호수도서관=청라호수도서관 음악섬=플라워?뮤직?아일랜드 야외음악당',
  ulsan: '국가정원=태화강?국가정원 전망대=태화강?전망대 은월봉',
  ikseon: '탑골공원 쌈지길 운현궁 종묘=정전 청계천 삼일빌딩',
  gamcheon: '관음정사=Gwaneumjeongsa?Temple 아미성당',
  daereung: '황남대총=대릉원?황남대총 천마총 미추왕릉 봉황대 금관총',
  gangneung: '경포호 경포해수욕장 씨마크호텔 아쿠아리움=경포아쿠아리움',
  seongsu: '디올=디올?성수 신도리코 세종타워=더리브?세종타워 큐브=큐브엔터테인먼트 서울숲IT밸리=서울숲?IT밸리 성수근린공원',
  dongtan: '동탄호수 라크몽 레이크꼬모 어울림센터=동탄호수공원?어울림센터 그랑파사쥬=동탄호수공원?그랑파사쥬',
  banpo: '반포대교 잠수교 서래섬 반포한강공원',
  sejong: '호수공원=세종?호수 국립세종도서관 대통령기록관 정부세종청사=정부세종청사?중앙동 세종중앙공원',
  seogwipo: '이중섭미술관 자구리공원 걸매생태공원 서귀포성당',
  misa: '미사호수공원 미사역사일가공원 효성해링턴타워=미사역효성해링턴타워 오벨리스크=미사강변오벨리스크',
  bukhang: '아스티호텔=아스티호텔?부산 부산항국제여객터미널 북항친수공원 마린센터',
  seonyudo: '선유도공원 양화대교 선유정 롯데홈쇼핑=롯데홈쇼핑?본사 양화한강공원',
  nodeul: '노들섬=노들섬?라이브하우스 한강대교 한강철교=한강철교?A선 용양봉저정 노들나루공원',
  pohang: '영일대해수욕장=영일대?해수욕장 여객선터미널=포항여객선터미널 포항세관 학산공원',
  shibuya: '시부야스크램블스퀘어=渋谷スクランブルスクエア 히카리에=渋谷ヒカリエ 세룰리안타워=セルリアンタワー 파르코=渋谷Parco 미야시타공원=宮下公園',
  eiffel: '에펠탑=Tour?Eiffel?2e?étage 샹드마르스=마르스?광장 사요궁',
  manhattan: '배터리파크=Battery?Park 시청공원=City?Hall?Park 뉴욕증권거래소=New?York?Stock?Exchange 트리니티교회=Trinity?Church',
  venice: '리알토다리=Ponte?di?Rialto 산마르코대성당=Basilica?di?San?Marco 두칼레궁=Palazzo?Ducale 페니체극장=Teatro?La?Fenice',
  fukuoka: '후쿠오카타워=福岡タワー 후쿠오카시박물관=福岡市博物館 모모치해변=ももち浜',
  singapore: '마리나베이샌즈=Marina?Bay?Sands?Tower?2 관람차=Singapore?Flyer 에스플러네이드=Esplanade?Theatre 헬릭스다리=Helix?Bridge 가든스바이더베이=Gardens?by?the?Bay',
  london: '타워브리지=Tower?Bridge 벨파스트함=HMS?Belfast 화이트타워=White?Tower 더샤드=The?Shard',
  amsterdam: '왕궁=Koninklijk?Paleis 서쪽교회=Westerkerk',
  hongkong: '국제금융센터=國際金融中心二期?Two?International?Finance?Centre 중국은행타워=中銀大廈?Bank?of?China?Tower 대관람차=香港摩天輪?The?Hong?Kong?Observation?Wheel 스타페리선착장=中環天星碼頭?Central?Star?Ferry?Pier',
  osaka: '미쓰데라=三津寺 삼각공원=三角公園 호젠지=法善寺 에비스다리=戎橋',
  prague: '카를교=Karlův?most 구시청사=Staroměstská?radnice 틴성당=Matka?Boží?před?Týnem 루돌피눔=Rudolfinum',
  kyoto: '야사카탑=八坂の塔 마루야마공원=円山公園 야사카신사=八坂神社 미나미자=南座',
  sf: '트랜스아메리카피라미드=Transamerica?Pyramid 페리빌딩=San?Francisco?Ferry?Building 엠바카데로센터=Embarcadero?Center?4',
  changdeok: '인정전=인정전 명정전=명정전 부용지=부용지 춘당지=춘당지',
  olympic: '세계평화의문=올림픽공원?세계평화의문 벨로드롬=벨로드롬 몽촌호=몽촌호 88호수=88호수',
  chicago: '윌리스타워=Willis?Tower 머천다이즈마트=Merchandise?Mart 데일리센터=Richard?J.?Daley?Center 시카고극장=Chicago?Theatre',
  tokyo: '도쿄역=東京駅丸の内駅舎 신마루노우치빌딩=新丸の内ビルディング 마루노우치빌딩=丸の内ビルディング 와다쿠라분수공원=和田倉噴水公園 도쿄국제포럼=東京国際フォーラム',
  seoulstation: '숭례문 서울스퀘어 서울역=문화역서울284 만리동광장 연세세브란스빌딩',
  konkuk: '일감호 더클래식500 건국대학교병원 커먼그라운드=커먼그라운드?(COMMON?GROUND) 상허기념도서관',
  sydney: '오페라하우스=Sydney?Opera?House 하버브리지=Sydney?Harbour?Bridge?-?South?Pylons 현대미술관=Museum?of?Contemporary?Art 왕립식물원=Royal?Botanic?Garden',
  barcelona: '카사밀라=Casa?Milà 카사바트요=Casa?Batlló 카사푼세스=Casa?de?les?Punxes 콘셉시오시장=Mercat?de?la?Concepció',
  rome: '콜로세움=Colosseo 콘스탄티누스개선문=Arco?di?Costantino 티투스개선문=Arco?di?Tito 원로원=Curia?Iulia 오피오언덕=Parco?del?Colle?Oppio',
  sindorim: '신도림역 테크노마트=테크노마트?신도림점 서부금융센터 해바라기공원=디큐브시티?해바라기?공원 도림천',
  istanbul: '아야소피아=Ayasofya 블루모스크=Sultanahmet?Camii 아야이레네=Aya?İrini?Kilisesi 고고학박물관=İstanbul?Arkeoloji?Müzesi',
  taipei: '타이베이101=台北101 세계무역센터=台北世界貿易中心 시청=臺北市政府 하얏트=君悅酒店',
  haeundae: '엘시티=랜드마크타워 해수욕장=해운대?해수욕장 해운대구청 온천센터=해운대온천센터 그랜드조선=그랜드조선?부산',
  dubai: '부르즈할리파=برج?خليفة 두바이몰=دبي?مول 오페라극장=دار?دبي?للأوبرا 분수호수=بحيرة?برج?خليفة',
  nampo: '부산타워 자갈치시장=Jalgachi?Market 국제시장 용두산공원',
  timessquare: '브라이언트공원=Bryant?Park 록펠러센터=30?Rockefeller?Plaza 공립도서관=Stephen?A.?Schwarzman?Building 타임스스퀘어빌딩=Times?Square?Building',
  hahoe: '양진당 충효당 만송정숲=Mansongjeong?Pine?Tree?Forest 하회교회',
  copenhagen: '니하운=Nyhavn 프레데릭교회=Marmorkirken 아말리엔정원=Amaliehaven 국립극장=Skuespilhuset',
  naksan: '낙산공원 마로니에공원 아르코예술극장 대학로뮤지컬=대학로?뮤지컬센터',
  kualalumpur: '페트로나스트윈타워=Menara?Berkembar?Petronas KLCC공원=KLCC?Park 심포니호수=Tasik?Simfoni 수리아몰=Suria?KLCC',
  lisbon: '리스본대성당=Sé?de?Lisboa 상조르즈성=Núcleo?Museológico?do?Castelo?de?São?Jorge 산타주스타엘리베이터=Elevador?de?Santa?Justa 카르무수도원=Igreja?do?Convento?de?Santa?Maria?do?Carmo 코메르시우광장=Praça?do?Comércio',
  magok: '서울식물원 식물문화센터 LG아트센터=LG아트센터?서울 마곡중앙광장 코오롱타워=코오롱?원앤온리?타워',
  budapest: '부다왕궁=Budavári?Palota 국회의사당=Országház 어부의요새=Halászbástya 마차시성당=Budavári?Nagyboldogasszony-templom',
  itaewon: '이슬람중앙성원=이슬람교서울중앙성원 해밀톤호텔=헤밀턴?호텔 제일기획 용산구청',
  gyochon: '월정교=월정교 첨성대=첨성대 계림=경주?계림',
  suseong: '수성못 수성스퀘어',
  sinchon: '세브란스병원=세브란스병원?본관 연세암병원 현대백화점=현대 창천문화공원 창천근린공원',
  apgujeong: '갤러리아서관=갤러리아백화점?웨스트 갤러리아동관=갤러리아백화점?이스트 도산공원 호림아트센터',
  florence: '피렌체대성당=Cattedrale?di?Santa?Maria?del?Fiore 베키오궁전=Palazzo?Vecchio 우피치미술관=Galleria?degli?Uffizi 산로렌초성당=Basilica?di?San?Lorenzo 산타마리아노벨라=Basilica?di?Santa?Maria?Novella',
  stockholm: '스톡홀름궁전=Stockholms?slott 국회의사당=Riksdagshuset 오페라극장=Operahuset 국립미술관=Nationalmuseum 로센바드=Rosenbad',
  bangkok: '왕실사무처=สำนักพระราชวัง 국방부=กระทรวงกลาโหม 대법원=ศาลฏีกา',
  athens: '파르테논신전=Παρθενών 헤파이스토스신전=Ναός?Ηφαίστου 아크로폴리스박물관=Μουσείο?Ακρόπολης 아탈로스주랑=Στοά?του?Αττάλου 헤로데스극장=Ωδείο?Ηρώδου?Αττικού 아테네대성당=Μητροπολιτικός?Ναός?Αθηνών',
  toronto: '시엔타워=CN?Tower 로저스센터=Rogers?Centre 유니언역=Union?Station 스코샤뱅크아레나=Scotiabank?Arena 로열요크호텔=Fairmont?Royal?York?Hotel 라운드하우스공원=Roundhouse?Park',
  shanghai: '동방명주=东方明珠电视塔 상하이타워=上海中心大厦 진마오타워=金茂大厦 세계금융센터=上海环球金融中心 국제금융센터=国金中心二期 루자쭈이공원=陆家嘴绿地',
  expo: '한빛탑 엑스포다리 기초과학연구원 대전신세계=대전신세계백화점?Art?&?Science 대전컨벤션센터 엑스포과학공원',
  louvre: '루브르피라미드=Pyramide?du?Louvre 루브르박물관=Palais?du?Louvre 팔레루아얄=Palais?Royal 프랑스학사원=Institut?de?France 카루젤다리=Pont?du?Carrousel 예술의다리=Pont?des?Arts',
  giza: '쿠푸왕피라미드=هرم?خوفو 카프레왕피라미드=هرم?خفرع 멘카우레왕피라미드=هرم?منقرع 스핑크스=أبو?الهول',
  brooklyn: '브루클린브리지파크=Brooklyn?Bridge?Park 맨해튼스퀘어=One?Manhattan?Square 피어17=Pier?17 엠파이어스토어스=Empire?Stores',
  yongsan: '용산역 아모레퍼시픽=아모레퍼시픽?본사 LS용산타워 전자랜드 선인상가=선인상가?21동 드래곤힐스파=Dragon?Hill?Spa',
  vancouver: '캐나다플레이스=Canada?Place 컨벤션센터=Vancouver?Convention?Centre?West 하버센터=Harbour?Centre 워터프론트역=Waterfront?Station 하버그린공원=Harbour?Green?Park',
  vienna: '슈테판대성당=Stephansdom 호프부르크왕궁=Hofburg 노이에부르크=Neue?Burg 그라벤거리=Graben 부르크정원=Burggarten',
  munich: '프라우엔교회=Frauenkirche 새시청=Neues?Rathaus 국립극장=Bayerisches?Nationaltheater 빅투알리엔시장=Viktualienmarkt 성미하엘교회=Sankt?Michael',
  berlin: '베를린대성당=Berliner?Dom 붉은시청=Rotes?Rathaus 베를린궁전=Berliner?Schloss 페르가몬박물관=Pergamonmuseum 알렉산더광장역=Bahnhof?Alexanderplatz 니콜라이교회=Nikolaikirche',
  moscow: '성바실리대성당=Собор?Василия?Блаженного 굼백화점=Государственный?универсальный?магазин?(ГУМ) 역사박물관=Исторический?музей 크렘린궁전=Большой?Кремлёвский?дворец',
  hawaii: '와이키키해변=Waikīkī?Beach 로열하와이안호텔=Royal?Hawaiian?Hotel 쉐라톤와이키키=Sheraton?Waikiki 모아나호텔=Moana?Hotel 하얏트리젠시=Hyatt?Regency?Waikiki?Beach?Resort?and?Spa',
  macau: '몬테요새=大炮台?Fortaleza?do?Monte 카몽이스공원=白鴿巢公園?Jardim?Luís?de?Camões',
  dubrovnik: '로브리예나츠요새=Lovrijenac 렉터궁전=Knežev?dvor 스폰자궁전=Palača?Sponza 민체타탑=Minčeta 성블라이세성당=Crkva?sv.?Vlaha 레벨린요새=Revelin',
  hanoi: '호안끼엠호수=Hồ?Hoàn?Kiếm 성요셉성당=Nhà?thờ?Lớn 리타이또공원=Vườn?hoa?Lý?Thái?Tổ 하노이우체국=Bưu?điện?Hà?Nội',
  edinburgh: '에든버러성=The?Great?Hall 웨이벌리역=Edinburgh?Waverley 뉴칼리지=New?College 프린스스트리트가든=West?Princes?Street?Gardens',
  sevilla: '세비야대성당=Catedral?de?Sevilla 투우장=Plaza?de?Toros?de?la?Real?Maestranza?de?Caballería?de?Sevilla 알폰소13세호텔=Hotel?Alfonso?XIII 알카사르정원=Jardines?del?Palacio 황금의탑=Torre?del?Oro',
  milan: '밀라노두오모=Duomo?di?Milano 갤러리아=Galleria?Vittorio?Emanuele?Secondo 스칼라극장=Teatro?alla?Scala 왕궁=Palazzo?Reale 마리노궁=Palazzo?Marino',
  washington: '백악관잔디=South?Lawn 자연사박물관=National?Museum?of?Natural?History 타이들베이슨=Tidal?Basin 리플렉팅풀=Reflecting?Pool',
  zurich: '그로스뮌스터=Grossmünster 중앙도서관=Zentralbibliothek?Zürich 프레디거교회=Predigerkirche',
  osakajo: '오사카성공원=大阪城公園 니시노마루정원=西の丸庭園 매화숲=梅林 호코쿠신사=豊国神社 오사카성홀=大阪城?ホール',
  seattle: '스페이스니들=Space?Needle 팝문화박물관=MoPOP:?Museum?of?Pop?Culture 시애틀센터=Seattle?Center 기후서약아레나=Climate?Pledge?Arena 태평양과학관=Pacific?Science?Center',
  salzburg: '호엔잘츠부르크성=Festung?Hohensalzburg 대성당=Salzburger?Dom 축제극장=Großes?Festspielhaus 대학교회=Kollegienkirche 장크트페터성당=Stiftskirche?Sankt?Peter',
  porto: '포르투대성당=Sé?do?Porto 볼사궁전=Palácio?da?Bolsa 히베이라성벽=Muro?da?Ribeira 모후정원=Jardim?do?Morro 세하두필라르수도원=Mosteiro?da?Serra?do?Pilar',
  helsinki: '헬싱키대성당=Helsingin?tuomiokirkko 우스펜스키성당=Uspenskin?katedraali 마켓광장=Kauppatori 시청=Helsingin?kaupungintalo 토베얀손공원=Tove?Janssonin?puisto',
  krakow: '직물회관=Sukiennice 성모승천대성당=Bazylika?Wniebowzięcia?Najświętszej?Maryi?Panny 플란티공원=Planty 성프란치스코성당=Bazylika?Świętego?Franciszka?z?Asyżu 콜레기움마이우스=Collegium?Maius',
  kiyomizu: '본당=本堂 인왕문=仁王門 삼중탑=三重塔 다보탑=多寶閣 고야스탑=子安塔',
  beijing: '태화전=太和殿 건청궁=乾清宫 보화전=保和殿 오문=午门 신무문=神武门 동화문=东华门 서화문=西华门 어화원=御花园',
  taj: '타지마할 대문=Darwaza-i-Rauza 모스크=Taj?Mahal?Masjid 자와브=Jawab',
  montmichel: '수도원=Église?abbatiale 라메르베유=La?Merveille 생피에르성당=Église?Saint-Pierre',
  notredame: '노트르담대성당=Cathédrale?Notre-Dame?de?Paris 최고재판소=Palais?de?Justice?de?Paris 파리시청=Hôtel?de?ville',
  himeji: '고코엔=好古園 산노마루광장=三の丸広場 비젠마루=備前丸',
  bulguksa: '대웅전=대웅전 극락전=극락전 무설전=무설전 자하문=자하문 석가탑=삼층석탑 다보탑=다보탑',
  zaanse: '데캇풍차=De?Kat 데즈커풍차=De?Zoeker 어린양풍차=Het?Jonge?Schaap 하위스만풍차=De?Huisman',
  stpetersburg: '겨울궁전=Зимний?дворец 새에르미타주=Новый?Эрмитаж 총참모부=Главный?штаб 에르미타주극장=Эрмитажный?театр',
  riga: '성베드로성당=Svētā?Pētera?baznīca 리가대성당=Rīgas?Doms 리가성=Rīgas?Pils 시청사=Rīgas?Rātsnams 대길드=Lielā?Ģilde',
  nara: '대불전=大仏殿 남대문=南大門 중문=中門 정창원=正倉院 개산당=開山堂',
  tongdosa: '대웅전=대웅전 금강계단=금강계단 일주문=일주문 천왕문=천왕문 만세루=만세루 성보박물관=성보박물관 극락보전=극락보전 대광명전=대광명전',
  neuschwanstein: '궁전동=Palas 기사동=Ritterhaus 문루=Torbau 여인동=Kemenate',
  tallinn: '시청사=Raekoda 성니콜라스성당=Niguliste?kirik 톰성당=Toomkirik 알렉산더네프스키성당=Aleksander?Nevski?katedraal 성령성당=Pühavaimu?kirik',
  bruges: '종탑=Stadshallen 성모교회=Onze-Lieve-Vrouwekerk 시청=Stadhuis?Brugge 구세주성당=Sint-Salvatorskathedraal 성발부르가성당=Sint-Walburgakerk',
  angkor: '십자회랑=ថែវឈើឆ្កាង',
  pisa: '사탑=Torre?di?Pisa 대성당=Cattedrale?di?Santa?Maria?Assunta 세례당=Battistero?di?San?Giovanni 납골당=Camposanto?Monumentale',
  blue: '대정원 영빈관 관저 상춘재 춘추관 집옥재 사랑채=청와대?사랑채',
  shirakawa: '묘젠지=明善寺郷土館 나가세가=長瀬家 간다가=神田家?Kanda?House 와다가=和田家住宅',
  rothenburg: '시청=Rathaus 성야콥교회=St.?Jakob 프란치스코교회=Franziskanerkirche 성요하네스교회=St.?Johannis',
  chichen: '쿠쿨칸피라미드=Templo?de?Kukulkán 전사의신전=Templo?de?los?Guerreros 재규어신전=Templo?de?los?Jaguares 해골제단=Plataforma?de?los?Cráneos?o?Tzompantli 금성제단=Plataforma?de?Venus',
  stonehenge: '힐스톤=Heel?Stone 희생석=Slaughter?Stone 제단석=Altar?Stone',
  haeinsa: '장경판전 대적광전 구광루 봉황문 일주문 극락전 용탑선원',
  hallstatt: '개신교회=Evangelische?Kirche?Hallstatt 산위성당=Pfarrkirche?Maria?am?Berg 세계유산박물관=Welterbemuseum?Hallstatt',
  delft: '새교회=Nieuwe?Kerk 옛교회=Oude?Kerk 프린센호프=Het?Prinsenhof 마리아성당=Maria?van?Jessekerk',
  mdina: '성바오로대성당=Katidral?ta’?San?Pawl 카르멜수도원=Kunvent?Karmelitan 빌헤나궁전=Palazzo?Vilhena',
  rhodes: '기사단장의궁전=Παλάτι?του?Μεγάλου?Μάγιστρου 고고학박물관=Αρχαιολογικό?Μουσειο 새시장=Νέα?Αγορά',
  krumlov: '윗성=Horní?hrad 흐라데크=Hrádek 바로크극장=Zámecké?barokní?divadlo 양조장=Městský?pivovar 예수회대학=Jezuitská?kolej',
  colmar: '생마르탱성당=Collégiale?Saint-Martin 생마티외교회=Église?Saint-Matthieu 덮인시장=Marché?couvert',
  burano: '산마르티노성당=Chiesa?di?San?Martino 종탑=Campanile',
}
const WIDTH = { motorway: 24, trunk: 22, primary: 20, secondary: 16, tertiary: 11, residential: 6, living_street: 5, unclassified: 6, service: 4, pedestrian: 6, footway: 2, path: 1.6, steps: 2, cycleway: 2.4, motorway_link: 8, trunk_link: 8, primary_link: 8, secondary_link: 7, tertiary_link: 6 }
const GREEN = { grass: 'grass', greenery: 'grass', grassland: 'grass', garden: 'grass', park: 'park', wood: 'wood', forest: 'wood', shrubbery: 'wood', pitch: 'pitch', track: 'pitch', playground: 'pitch', sand: 'sand', beach: 'sand' }

const num = (s) => (s === undefined ? NaN : parseFloat(String(s).split(';')[0]))
/** 자료에 적는 고리(x,y,x,y..., 0.1m)를 점들로, 그리고 건물이 선 네모의 가운데(m) */
const pairs = (f) => f.reduce((o, v, i) => (i % 2 ? o.at(-1).push(v) : o.push([v]), o), [])
const heart = (b) => [0, 1].map((k) => { const l = b[4][0].filter((_, i) => i % 2 === k); return (Math.min(...l) + Math.max(...l)) / 20 })
const called = (t) => (/[가-힣]/.test(t.name ?? '') ? t.name : t['name:ko'] ?? t.name) // 다른 나라 건물은 한글 이름이 있으면 그것을
const area = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2)
const mid = (r) => { const n = r.length; return [r.reduce((s, p) => s + p[0], 0) / n, r.reduce((s, p) => s + p[1], 0) / n] }
const inside = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = [r[i], r[j]]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c } return c }
const rand = (id, k = 0) => { const x = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x) }

/** 에펠탑: 바깥 폭과 다리 굵기를 높이마다 재어 [높이, 바닥 높이, 네모] 로 쌓는다. 네 변은 동서남북에서 45도 돌아 있다 */
function eiffel([cx, cy]) {
  const at = (h, l) => { const i = Math.max(1, l.findIndex((p) => p[0] >= h)); const [a, b] = [l[i - 1], l[i]]; return a[1] + ((b[1] - a[1]) * (h - a[0])) / (b[0] - a[0]) }
  const half = (h) => at(h, [[0, 62], [57, 34], [115, 19], [190, 9.5], [276, 5], [330, 2]])
  const leg = (h) => at(h, [[0, 26], [57, 16], [115, 11], [330, 11]])
  const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [cx + (x - y) * Math.SQRT1_2, cy + (x + y) * Math.SQRT1_2])
  const out = []
  for (let z = 0; z < 276; ) {
    const top = z < 57 ? Math.min(57, z + 5.7) : z < 115 ? Math.min(115, z + 5.8) : z + 11.5
    const [w, l] = [half((z + top) / 2), leg((z + top) / 2)]
    if (z >= 115) out.push([top, z, box(-w, -w, w, w)])
    else for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) out.push([top, z, box(Math.min(i * w, i * (w - l)), Math.min(j * w, j * (w - l)), Math.max(i * w, i * (w - l)), Math.max(j * w, j * (w - l)))])
    z = Math.round(top * 10) / 10
  }
  for (const [z, t, w] of [[57, 5, 38], [115, 5, 22], [276, 6, 9], [282, 10, 5], [292, 38, 1.6]]) out.push([z + t, z, box(-w, -w, w, w)])
  return out
}

/** 타이베이 101: 아래는 좁아지고 그 위로 여덟 층씩 벌어지는 마디 여덟, 꼭대기 단과 첨탑 */
function bamboo([cx, cy]) {
  const out = []
  // 모서리를 접어 들인 네모
  const slab = (top, min, w, cut = 0.16) => { const k = w * (1 - cut); const c = [[k, -w], [k, -k], [w, -k]].flatMap(([a, b]) => [[a, b]]); out.push([top, min, [0, 1, 2, 3].flatMap((i) => c.map(([a, b]) => { const [x, y] = [[a, b], [-b, a], [-a, -b], [b, -a]][i]; return [cx + x, cy + y] }))]) }
  for (let i = 0; i < 5; i++) slab(((i + 1) * 110) / 5, (i * 110) / 5, 31 - i * 1.7)
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { const z = 110 + i * 34.5 + j * 11.5; slab(z + 11.5, z, 20.5 + j * 2.6) }
  slab(400, 386, 17); slab(424, 400, 13); slab(439, 424, 10); slab(448, 439, 6); slab(508, 448, 1.8)
  return out
}

/** 오사카성 천수각. 층마다 지붕의 방향을 바꾼다 */
function keep([cx, cy]) {
  const box = (a, b) => [[cx - a, cy - b], [cx + a, cy - b], [cx + a, cy + b], [cx - a, cy + b]]
  return [
    ...[[5, 0, 30], [9, 5, 28], [13, 9, 26]].map(([top, min, a]) => [top, min, 0, 'rock', box(a, a)]),
    ...[[28, 13, 24, 20], [35, 23, 17.5, 20.5], [41.5, 30, 17.5, 14.5], [48, 37, 12, 14.5], [55, 43, 12, 9.5]].map(([top, min, a, b]) => [top, min, 1, 'tower', box(a, b)]),
  ]
}

/** 층마다 처마가 나온 목탑. 좁은 몸과 넓은 네모 지붕을 번갈아 쌓고 위로 갈수록 조금씩 줄인다 */
function pagoda(r, levels, height) {
  const [cx, cy] = mid(r)
  const full = Math.sqrt(area(r)) / 2
  // 바닥의 긴 변 방향으로 맞춘다
  const long = r.map((p, i) => [r[(i + 1) % r.length][0] - p[0], r[(i + 1) % r.length][1] - p[1]]).sort((a, b) => Math.hypot(...b) - Math.hypot(...a))[0]
  const turn = Math.atan2(long[1], long[0])
  const box = (a) => [1, 3, 5, 7].map((k) => [cx + Math.cos(turn + (k * Math.PI) / 4) * a * Math.SQRT2, cy + Math.sin(turn + (k * Math.PI) / 4) * a * Math.SQRT2])
  const step = (height || full * 2 * (levels * 0.6 + 0.6)) / (levels + 0.6)
  const out = []
  for (let i = 0; i < levels; i++) {
    const a = full * (1 - (i * 0.32) / levels)
    out.push([(i + 0.7) * step, i * step, box(a * 0.66)], [(i + (i === levels - 1 ? 1.35 : 1.05)) * step, (i + 0.6) * step, box(a * 1.15), true])
  }
  return out
}

/** 지붕을 올린 다리(남북 방향). 기둥 두 줄 위에 긴 기와지붕, 양 끝에 두 층 문루 */
function gallery([x, y0, y1]) {
  const box = (cx, cy, a, b) => [[cx - a, cy - b], [cx + a, cy - b], [cx + a, cy + b], [cx - a, cy + b]]
  const out = [[9.5, 6, 1, box(x, (y0 + y1) / 2, 6, (y1 - y0) / 2 - 6)]]
  for (let y = y0 + 13; y < y1 - 11; y += 6.4) for (const d of [-4.6, 4.6]) out.push([6, 0, 0, box(x + d, y, 0.7, 0.7)])
  for (const y of [y0, y1]) out.push([8, 0, 1, box(x, y, 9.5, 6.5)], [14, 7, 1, box(x, y, 7.5, 5)])
  return out
}

/** 시드니 오페라하우스 지붕의 돛. 두 채가 나란히 서고 첫 장만 뒤를 본다. 단위는 10cm */
/** 자료에 적힌 지붕 모양이 돔(0), 양파(1), 뾰족(2), 불탑(3)이면 그 모양과 벽 끝 높이. 자잘하게 꺾인 바닥은 접지 않는다 */
function crown(t, shape, p, height, min) {
  const kind = t.man_made === 'stupa' ? 3 : { dome: 0, onion: 1, pyramidal: 2, cone: 2, spire: 2 }[shape]
  if (kind === undefined || p.length > 1) return
  const r = p[0]
  const [x, y] = [r.map((v) => v[0]), r.map((v) => v[1])]
  const [w, d] = [Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)]
  if (Math.max(w, d) > Math.min(w, d) * 1.8 || Math.max(w, d) < 2.4) return
  const c = [Math.min(...x) + w / 2, Math.min(...y) + d / 2]
  // 가운데에서 둘레가 다 보여야 한 점으로 모아 접을 수 있다
  const turn = r.slice(1).map((b, i) => (r[i][0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (r[i][1] - c[1]))
  if (kind < 3 && !turn.every((v) => v > -0.05) && !turn.every((v) => v < 0.05)) return
  if (kind === 3) return [3, Math.round(height * 1.2)] // 받침 한 단만 벽으로 두고 다 종처럼 접는다
  if (num(t['roof:height']) >= height * 0.95 && kind === 2) return [2, Math.round(min * 10)] // 바닥부터 뾰족한 피라미드
  const half = Math.min(w, d) / 2
  const rise = num(t['roof:height']) || num(t['roof:levels']) * 3 || [half * 1.05, half * 2.3, half * 1.3][kind]
  return [kind, Math.round(Math.max(min, height - Math.min(rise, Math.max(3, (height - min) * [0.9, 0.9, 0.6][kind]))) * 10)]
}

/** 둘레를 감싸는 가장 작은 네모 */
function box4(r) {
  let best
  for (let i = 1; i < r.length; i++) {
    const a = Math.atan2(r[i][1] - r[i - 1][1], r[i][0] - r[i - 1][0]), [c, s] = [Math.cos(a), Math.sin(a)]
    const [u, v] = [r.map(([x, y]) => x * c + y * s), r.map(([x, y]) => y * c - x * s)]
    const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)]
    const size = (u1 - u0) * (v1 - v0)
    if (!best || size < best[0]) best = [size, [[u0, v0], [u1, v0], [u1, v1], [u0, v1], [u0, v0]].map(([x, y]) => [x * c - y * s, x * s + y * c])]
  }
  return best[1]
}

/** 공 하나의 옆선: 가운데 높이, 반지름, 위아래로 이어지는 기둥의 반지름 */
function ball(h, r, neck, color, next) {
  const a = Math.asin(neck / r)
  return Array.from({ length: 8 }, (_, i) => { const t = a + ((Math.PI - a * 2) * i) / 7; return [r * Math.sin(t), h - r * Math.cos(t), i < 7 ? color : next] })
}

function sails() {
  const [dx, dy] = [0.227, 0.974]
  const at = (a, s) => [242 + dx * a + dy * s, -101 + dy * a - dx * s]
  const hall = (s, k, list) => list.map(([back, front, w, h]) => [...at(back, s), ...at(front, s), w * k, 13, h * k].map((n) => Math.round(n * 10)))
  const big = [[-30, -64, 15, 30], [-46, -8, 22, 54], [-14, 24, 19, 42], [14, 50, 15, 30]]
  return [...hall(-26, 1, big), ...hall(27, 0.84, big), ...hall(-34, 1, [[-70, -84, 7, 13], [-74, -58, 7, 14]])]
}

/** 끊어진 줄을 끝점끼리 이어 붙인다. 방향에 뜻이 없는 테두리(flip)는 뒤집어서도 잇는다 */
function join(lines, flip = false) {
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05
  const rest = lines.map((l) => [...l])
  const out = []
  while (rest.length) {
    const cur = rest.pop()
    for (let hit = true; hit && !same(cur[0], cur.at(-1)); ) {
      hit = false
      for (let i = 0; i < rest.length; i++) {
        let l = rest[i]
        if (flip && (same(l[0], cur[0]) || same(l.at(-1), cur.at(-1)))) l = l.toReversed()
        if (same(l[0], cur.at(-1))) cur.push(...l.slice(1))
        else if (same(l.at(-1), cur[0])) cur.unshift(...l.slice(0, -1))
        else continue
        rest.splice(i, 1)
        hit = true
        break
      }
    }
    out.push(cur)
  }
  return out
}

/** 네모 밖을 잘라 낸 줄 조각들 */
function clipLine(l, h) {
  const out = []
  let cur = null
  for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1], l[i]]
    const d = [b[0] - a[0], b[1] - a[1]]
    let [t0, t1] = [0, 1]
    for (const [p, q] of [[-d[0], a[0] + h], [d[0], h - a[0]], [-d[1], a[1] + h], [d[1], h - a[1]]]) {
      if (p === 0) { if (q < 0) t1 = -1 }
      else if (p < 0) t0 = Math.max(t0, q / p)
      else t1 = Math.min(t1, q / p)
    }
    if (t0 >= t1) { cur = null; continue }
    const at = (t) => [a[0] + d[0] * t, a[1] + d[1] * t]
    if (!cur || t0 > 0) out.push((cur = [at(t0)]))
    cur.push(at(t1))
    if (t1 < 1) cur = null
  }
  return out
}

/** 해안선(왼쪽이 땅)으로 바다 다각형을 만든다. 네모 가장자리는 시계 방향으로 돌아 닫는다 */
function sea(coast, h, isle) {
  // 닫힌 섬이 가장자리에 걸치면 판 밖에서 시작하게 돌린다. 안에서 시작하면 두 조각으로 갈라진다
  const rings = join(coast).map((r) => {
    const i = r.findIndex(([x, y]) => Math.abs(x) > h || Math.abs(y) > h)
    return i > 0 && Math.hypot(r[0][0] - r.at(-1)[0], r[0][1] - r.at(-1)[1]) < 0.05 ? [...r.slice(i, -1), ...r.slice(0, i + 1)] : r
  })
  const s = (p) => { // 가장자리를 시계 방향으로 잰 자리(0~4), 왼쪽 위에서 시작
    const [x, y] = [p[0] / h, p[1] / h]
    const e = 1e-6
    if (y > 1 - e) return (x + 1) / 2
    if (x > 1 - e) return 1 + (1 - y) / 2
    if (y < -1 + e) return 2 + (1 - x) / 2
    return 3 + (y + 1) / 2
  }
  const corner = [[-h, h], [h, h], [h, -h], [-h, -h]]
  const pieces = rings.flatMap((r) => clipLine(r, h)).filter((p) => p.length > 1)
  const open = pieces.filter((p) => Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) > 0.05)
  const islands = pieces.filter((p) => !open.includes(p))
  const polys = []
  const used = new Set()
  for (const start of open) {
    if (used.has(start)) continue
    const ring = []
    let cur = start
    do {
      used.add(cur)
      ring.push(...cur)
      const from = s(cur.at(-1))
      const next = open.map((p) => [(s(p[0]) - from + 4) % 4, p]).sort((a, b) => a[0] - b[0])[0]
      for (let c = Math.floor(from) + 1; c < from + next[0]; c++) ring.push(corner[c % 4])
      cur = next[1]
    } while (!used.has(cur))
    polys.push([ring])
  }
  if (isle) polys.push([corner])
  return islands.length && polys.length ? pc.difference(polys, ...islands.map((r) => [r])) : polys
}

/** 아홉 단 계단 피라미드. 네 면에 돌계단을 내고 꼭대기에 신전을 얹는다. [꼭대기, 바닥, 테두리] 를 돌려준다 */
function castle(x, y, side, deg) {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]
  const box = (w, d) => [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [x + a * c - b * s, y + a * s + b * c])
  const [R, H] = [side / 2, side * 0.44]
  const out = Array.from({ length: 9 }, (_, i) => { const r = R * (1 - i * 0.078); return [(H * (i + 1)) / 9, (H * i) / 9, box(r, r)] })
  for (let k = 0; k < 17; k++) {
    const r = R * (1.12 - (k / 17) * 0.72)
    for (const b of [box(r, R * 0.17), box(R * 0.17, r)]) out.push([(H * (k + 1)) / 18 + 0.25, (H * k) / 18, b])
  }
  return [...out, [H + side * 0.1, H, box(R * 0.24, R * 0.2)], [H + side * 0.12, H + side * 0.1, box(R * 0.27, R * 0.23)]]
}
/** 스톤헨지의 돌. 위에서 한 덩어리로 보이는 큰 것은 기둥 둘에 가로돌을 얹는다 */
function henge(p, [x, y]) {
  const a = area(p), [cx, cy] = mid(p), far = Math.hypot(cx - x, cy - y)
  const tall = far < 11 ? 6.2 : 4.4
  if (a < 3) return [[far > 25 ? 1.2 : 1.7, 0, p]]
  if (far > 25) return [[a > 10 ? 0.7 : 4.2, 0, p]]
  const g = box4(p), at = (i, j) => Math.hypot(g[i][0] - g[j][0], g[i][1] - g[j][1])
  const q4 = at(0, 1) >= at(1, 2) ? g : [g[1], g[2], g[3], g[0]]
  const cut = (f, t) => { const m = (i, j, k) => [0, 1].map((n) => q4[i][n] + (q4[j][n] - q4[i][n]) * k); return [m(0, 1, f), m(0, 1, t), m(3, 2, t), m(3, 2, f)] }
  if (a < 8) return [[tall, 0, p]]
  return [[tall, 0, cut(0.03, 0.38)], [tall, 0, cut(0.62, 0.97)], [tall + 1, tall, cut(0, 1)]]
}

for (const T of TOWNS) {
  let els = JSON.parse(readFileSync(`data/raw/${T.id}.json`, 'utf8')).elements
  const kx = 111320 * Math.cos((T.lat * Math.PI) / 180)
  const xy = (g) => [(g.lon - T.lon) * kx, (g.lat - T.lat) * 111320]
  if (T.isle) { // 썰물 때 걷는 갯벌 길은 바다 위에 뜨므로 뺀다
    const shore = els.find((e) => e.tags?.natural === 'coastline').geometry.map(xy)
    els = els.filter((e) => !/^(path|footway|track)$/.test(e.tags?.highway) || e.geometry?.map(xy).every((p) => inside(p, shore)))
  }
  const h = T.half
  const box = [[[-h, -h], [h, -h], [h, h], [-h, h]]]
  const line = (e) => (e.geometry ?? []).filter(Boolean).map(xy)
  const polys = (e) => {
    if (e.type === 'node') return []
    if (e.type === 'way') { const l = line(e); return l.length > 3 ? [[l]] : [] }
    const m = (role) => join(e.members.filter((x) => x.geometry && (x.role || 'outer') === role).map(line), true).filter((r) => r.length > 3)
    const outer = m('outer').map((r) => [r])
    const inner = m('inner').map((r) => [r])
    return !outer.length ? [] : inner.length ? pc.difference(outer, ...inner) : outer
  }
  const q = (n) => Math.round(n * 10)
  const ring = (r) => {
    const out = r.map((p) => [q(p[0]), q(p[1])]).filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1])
    if (out.length > 1 && out[0][0] === out.at(-1)[0] && out[0][1] === out.at(-1)[1]) out.pop()
    return out.flat()
  }
  const rings = (mp) => mp.map((p) => p.map(ring)).filter((p) => p[0].length >= 6)
  const cut = (mp) => { try { return mp.length ? pc.intersection(mp, box) : [] } catch { return [] } }

  const parts = els.filter((e) => e.tags?.['building:part'] && e.geometry).map((e) => ({ e, r: line(e) }))
  const buildings = []
  const caps = new Map() // 둥근 지붕과 뾰족지붕: [모양, 지붕이 시작하는 높이]
  let guessed = 0
  const temples = (T.greek ?? []).flatMap(([name, h]) => els.filter((e) => e.tags?.name === name && (e.geometry || e.members)).slice(0, 1).map((e) => [h, polys(e)[0][0], name]))
  const palace = els.filter((e) => e.type === 'way' && !e.tags?.building && e.tags?.name === '화성행궁' && e.geometry).map(line)
  for (const e of els) {
    const t = e.tags ?? {}
    const part = !!t['building:part']
    const kind = part ? t['building:part'] : T.stone && t.name && t.building === 'roof' ? 'temple' : t.building // 절에서 이름 있는 지붕은 전각이다
    if (!kind || (T.stone && kind === 'ruins') || (T.mills && t.man_made === 'windmill') || kind === 'no' || t.location === 'underground' || num(t.layer) < 0) continue
    const near = [[[-h + 5, -h + 5], [h - 5, -h + 5], [h - 5, h - 5], [-h + 5, h - 5]]]
    for (const p of T.clip?.test(t.name ?? '') ? pc.intersection(polys(e), near) : polys(e)) {
      const [cx, cy] = mid(p[0])
      if (p[0].some(([x, y]) => Math.abs(x) > h || Math.abs(y) > h) || Math.abs(cx) > h) continue // 판 밖으로 나가는 건물은 뺀다
      if (T.turns?.some(([x, y, r, n, , lean]) => Math.hypot(cx - x, cy - y) < r && (t.name === n || part && (lean || num(t.height) > 60)))) continue
      const greek = T.greek?.find((g) => g[0] === t.name)
      if (greek && !part || greek && kind === 'no') continue // 아래에서 따로 세운다
      if (T.greek && part && temples.some(([, g]) => inside([cx, cy], g))) continue
      if (T.castle && Math.hypot(cx - T.castle[0], cy - T.castle[1]) < T.castle[2] * 0.75) continue // 계단 피라미드는 아래에서 따로 쌓는다
      if (T.keep && Math.hypot(cx - T.keep[0], cy - T.keep[1]) < T.keep[2]) continue
      if (T.eiffel && Math.hypot(cx - T.eiffel[0], cy - T.eiffel[1]) < 75 && (num(t.min_height) > 50 || num(t.height) > 50)) continue
      if (part && T.bulbs?.some(([x, y, r, y0]) => Math.hypot(cx - x, cy - y) < r * 0.8 && num(t.min_height) >= y0)) continue
      const a = area(p[0])
      if (T.bamboo && part && Math.hypot(cx - T.bamboo[0], cy - T.bamboo[1]) < 45 && (num(t['building:levels']) > 40 || num(t.min_height) > 380)) continue
      const tower = part && T.tower && inside([cx, cy], T.tower.r) && (num(t['building:levels']) > 40 || num(t.height) > 150)
      if (tower && kind === 'roof') continue // 탑을 비스듬히 덮는 유리 겉면. 곧게 세우면 기둥이 되므로 뺀다
      const floor = tower ? T.tower.floor : 3.3
      if (a < 6 && !(num(t.height) > 300)) continue // 아주 높은 탑의 가는 꼭대기는 남긴다
      if (T.terrace && !part && a > 3000 && parts.some((x) => inside(mid(x.r), p[0]))) continue // 기단 전체를 두른 테두리
      // 부분으로 나눠 그린 건물은 부분만 쓴다
      if (!part && parts.filter((x) => inside(mid(x.r), p[0])).reduce((s, x) => s + area(x.r), 0) > a * 0.5) continue
      let height = T.sails && t.name === 'Sydney Opera House' ? 13 : num(t.height)
      if (T.squat && T.squat[0] === t.name) height = T.squat[1]
      if (part && height < 0.1) continue // 바닥에 깔린 조각. 자료에 0 으로 적혀 있다
      if (!(height > 0)) height = num(t['building:levels']) * floor
      const guess = !(height > 0)
      if (guess) {
        guessed++
        const r = rand(e.id)
        height = kind === 'roof' ? 4 : a < 180 ? 4 + r * 1.6 : kind === 'house' || kind === 'detached' ? 5 + r * 2 : 6.6 + Math.floor(r * 3) * 3.3
        if (T.low) height = Math.min(height, T.low + r)
      }
      if (t.man_made === 'stupa' && guess) height = Math.max(12, Math.sqrt(a) * 1.9) // 불탑은 바닥보다 두 배 가까이 높다
      if (T.terrace && part && height <= T.terrace) {
        buildings.push([q(t['roof:shape'] === 'skillion' ? height / 2 : height), 0, 0, 'rock', ...rings([p])]) // 비스듬한 계단은 반 높이로
        continue
      }
      const min = num(t.min_height) || num(t['building:min_level']) * floor || 0
      if (min >= height && num(t.height) > 0) continue // 두께 없이 적힌 옥상 조각은 뺀다
      // 떠 있는 층부터 센 층수로 적힌 부분은 그만큼 올린다
      if (min >= height) height += min
      // 옛 동네의 집은 기와 맞배지붕으로. 자료에 지붕 모양이 있으면 그것을 따른다
      const shape = T.sails && t.name === 'Sydney Opera House' ? 'flat' : t['roof:shape'] ?? (T.tile?.({ t, a, height, palace: palace.some((r) => inside([cx, cy], r)) }) && kind !== 'roof' ? 'gabled' : 'flat')
      const cap = tower || kind === 'roof' ? undefined : crown(t, shape, p, height, min)
      const roof = cap || shape === 'flat' || shape === 'skillion' ? 0 : 1
      const hall = T.halls?.[t.name]
      if (hall) {
        const [xs, ys] = [0, 1].map((k) => p[0].map((v) => v[k])).map((l) => [Math.min(...l), Math.max(...l)])
        const [mx, my, w, d] = [(xs[0] + xs[1]) / 2, (ys[0] + ys[1]) / 2, (xs[1] - xs[0]) / 2, (ys[1] - ys[0]) / 2]
        for (const [top, low, k] of [[hall * 0.56, 0, 1], [hall, hall * 0.36, 0.72]]) buildings.push([q(top), q(low), 1, 'hall', [ring([[mx - w * k, my - d * k], [mx + w * k, my - d * k], [mx + w * k, my + d * k], [mx - w * k, my + d * k]])], ...(called(t) ? [called(t)] : [])])
        continue
      }
      if (kind === 'pagoda' && !part) {
        for (const [top, low, r, peak] of pagoda(p[0], num(t['building:levels']) || 1, num(t.height))) {
          const made = [q(top), q(low), 0, 'temple', [ring(r)], ...(called(t) ? [called(t)] : [])]
          if (peak) caps.set(made, [4, q(low)])
          buildings.push(made)
        }
        continue
      }
      const made = [q(height), q(min), roof + (guess ? 2 : 0), T.castle && t.historic === 'ruins' ? 'rock' : tower || part && T.marble && Math.hypot(cx - T.marble[0], cy - T.marble[1]) < T.marble[2] ? 'tower' : kind, ...rings([p]), ...(called(t) ? [called(t)] : [])]
      if (cap) caps.set(made, cap)
      buildings.push(made)
    }
  }
  for (const [x, y, r, y0, y1] of T.bulbs ?? []) {
    const made = [q(y1), q(y0), 0, 'yes', [ring(Array.from({ length: 12 }, (_, k) => [x + Math.cos((k * Math.PI) / 6) * r * 0.9, y + Math.sin((k * Math.PI) / 6) * r * 0.9]))]]
    caps.set(made, [1, q(y0)])
    buildings.push(made)
  }
  if (T.castle) for (const [top, low, r] of castle(...T.castle)) buildings.push([q(top), q(low), 0, 'rock', [ring(r)]])
  if (T.henge) for (const e of els) if (e.type === 'way' && e.geometry && (e.tags?.historic ?? e.tags?.natural) === 'stone') {
    for (const [top, low, r] of henge(polys(e)[0][0], T.henge)) buildings.push([q(top), q(low), 0, 'rock', [ring(r)]])
  }
  // 아래를 받치던 조각이 판 밖이라 빠졌으면 위 조각만 공중에 뜬다. 받침이 없어진 조각을 더 없을 때까지 뺀다
  const span = buildings.map((b) => { const f = b[4][0]; const [x, y] = [f.filter((_, i) => !(i % 2)), f.filter((_, i) => i % 2)]; return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] })
  for (let again = true; again;) {
    again = false
    for (let i = buildings.length; i--;) {
      const [b, a] = [buildings[i], span[i]]
      if (b[1] <= 250 || buildings.some((o, k) => k !== i && o[1] < b[1] && o[0] >= b[1] - 60 && span[k][0] < a[2] + 80 && span[k][2] > a[0] - 80 && span[k][1] < a[3] + 80 && span[k][3] > a[1] - 80)) continue
      buildings.splice(i, 1), span.splice(i, 1), again = true
    }
  }
  // 현수교 기둥은 따로 세우니 그 자리에 겹친 작은 건물은 뺀다
  for (const [x0, y0, x1, y1, half] of T.hangs ?? []) for (let i = buildings.length; i--;) {
    const [a, b, c, d] = span[i]
    if ([[x0, y0], [x1, y1]].some(([x, y]) => Math.hypot((a + c) / 20 - x, (b + d) / 20 - y) < half * 2.5)) buildings.splice(i, 1), span.splice(i, 1)
  }
  for (const [top, g] of temples) buildings.push([q(top), 0, 1, 'greek', [ring(box4(g))]])
  if (T.rock) {
    const tiers = [...(T.steps ?? []), T.rock]
    for (const b of buildings) {
      const f = b[4][0], n = f.length / 2
      const at = [0, 1].map((k) => f.filter((_, j) => j % 2 === k).reduce((a, c) => a + c, 0) / n / 10)
      const up = q(tiers.findLast(([, edge]) => inside(at, edge))?.[0] ?? 0)
      b[0] += up, b[1] += up
      if (caps.has(b)) caps.set(b, [caps.get(b)[0], caps.get(b)[1] + up])
    }
    // 벼랑은 돌빛 색지 세 겹을 조금씩 들여 쌓는다
    tiers.forEach(([high, edge], i) => {
      const [cx, cy] = mid(edge), low = tiers[i - 1]?.[0] ?? 0
      ;[1.16, 1.07, 1].forEach((k, j) => buildings.push([q(low + ((high - low) * (j + 1)) / 3), q(low + ((high - low) * j) / 3), 0, 'rock', [ring(edge.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]))]]))
    })
  }
  // 첨성대는 병처럼 허리가 들어간 돌탑으로 쌓는다
  if (T.id === 'gyochon') {
    const i = buildings.findIndex((b) => b[5] === '첨성대')
    const f = buildings[i][4][0], n = f.length / 2
    const [cx, cy] = [0, 1].map((k) => f.filter((_, j) => j % 2 === k).reduce((a, b) => a + b, 0) / n / 10)
    buildings.splice(i, 1, ...[3.1, 3, 2.85, 2.65, 2.4, 2.15, 1.95, 1.85, 1.85, 2.1].map((r, j) => [q((j + 1) * 1.5), q(j * 1.5), 0, 'tower', [ring(Array.from({ length: 12 }, (_, k) => [cx + Math.cos((k * Math.PI) / 6) * r * 2.1, cy + Math.sin((k * Math.PI) / 6) * r * 2.1]))], '첨성대']))
  }
  if (T.walk) buildings.push(...gallery(T.walk).map(([top, min, roof, r]) => [q(top), q(min), roof, 'temple', [ring(r)], T.walk[3]]))
  // 풍차
  const [towers, mills] = [[], []]
  if (T.mills) for (const e of els) {
    if (e.tags?.man_made !== 'windmill') continue
    const [x, y] = e.geometry ? mid(line(e).slice(0, -1)) : xy(e)
    if (Math.max(Math.abs(x), Math.abs(y)) > h - 14) continue
    const k = T.mills[1].test(e.tags.name ?? '') ? 0.75 : 1.35
    const wood = ['#5f8f6f', '#a9684a', '#4f7f8a'][mills.length % 3]
    towers.push([q(x), q(y), [[8, 0, '#efe0c4'], [8, 5, wood], [9.6, 5.4, '#fdf6e6'], [9.6, 6.2, '#e9dcc6'], [5.8, 6.4, wood], [4, 16, '#fdf6e6'], [4.5, 16.4, '#7a6248'], [3.4, 19, '#7a6248'], [0, 20.6, '#7a6248']].map(([r, z, c]) => [q(r * k), q(z * k), c])])
    const a = ((90 - T.mills[0]) * Math.PI) / 180
    mills.push([q(x + Math.cos(a) * 5.6 * k), q(y + Math.sin(a) * 5.6 * k), +Math.atan2(Math.cos(a), -Math.sin(a)).toFixed(3), q(12.5 * k), q(17.4 * k)])
  }
  // 돌탑. [x, y, 바닥 반폭, 층수, 높이]
  for (const [x, y, a, levels, high] of T.stone ?? []) for (const [top, min, r] of pagoda([[x - a, y - a], [x + a, y - a], [x + a, y + a], [x - a, y + a]], levels, high)) buildings.push([q(top), q(min), 0, 'rock', [ring(r)]])
  if (T.keep) for (const [top, min, roof, kind, r] of keep(T.keep)) buildings.push([q(top), q(min), roof, kind, [ring(r)], ...(kind === 'rock' ? [] : [T.keep[3]])])
  if (T.eiffel) for (const [top, min, r] of eiffel(T.eiffel)) buildings.push([q(top), q(min), 0, 'tower', [ring(r)], '에펠탑'])

  if (T.bamboo) for (const [top, min, r] of bamboo(T.bamboo)) buildings.push([q(top), q(min), 0, 'tower', [ring(r)], '타이베이 101'])

  const green = []
  const water = []
  const roads = []
  const plaza = []
  const trees = []
  const walls = []
  const piers = []
  const mounds = []
  const rails = []
  for (const e of els) {
    const t = e.tags ?? {}
    if (e.type === 'node') { if (t.natural === 'tree') { const p = xy(e); if (Math.max(...p.map(Math.abs)) < h - 2) trees.push(p.map(q)) } continue }
    if (t.natural === 'tree_row') {
      for (const l of clipLine(line(e), h - 2)) for (let i = 1; i < l.length; i++) {
        const n = Math.max(1, Math.round(Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]) / 8))
        for (let k = 0; k < n; k++) trees.push([0, 1].map((c) => q(l[i - 1][c] + ((l[i][c] - l[i - 1][c]) * k) / n)))
      }
      continue
    }
    // 고분은 풀밭이 아니라 언덕으로 쌓는다. 높이가 없으면 크기로 어림한다
    if (t.tomb === 'tumulus') {
      for (const p of cut(polys(e))) mounds.push([q(num(t.height) || Math.sqrt(area(p[0])) * 0.24), ring(p[0])])
      continue
    }
    const g = GREEN[t.natural] ?? GREEN[t.landuse] ?? (T.paddy && t.landuse === 'farmland' ? 'grass' : undefined) ?? GREEN[t.leisure]
    if (t.natural === 'water' && t.location !== 'underground') water.push(...cut(polys(e)))
    else if (g) for (const p of rings(cut(polys(e)))) green.push([g, p])
    if (t.highway && WIDTH[t.highway] && t.tunnel !== 'yes' && !(num(t.layer) < 0) && t.indoor !== 'yes') {
      if (t.area === 'yes') plaza.push(...rings(cut(polys(e))))
      else {
        const w = num(t.width) || (num(t.lanes) ? num(t.lanes) * 3.2 : WIDTH[t.highway])
        for (const l of clipLine(line(e), h)) roads.push([q(w), t.bridge && t.bridge !== 'no' ? 1 : 0, t.highway, l.flatMap((p) => p.map(q))])
      }
    }
    if (/^(rail|subway|light_rail|monorail|tram|narrow_gauge)$/.test(t.railway) && t.tunnel !== 'yes' && !(num(t.layer) < 0) && !/yard|siding|crossover|spur/.test(t.service)) {
      for (const l of clipLine(line(e), h)) rails.push([(t.bridge && t.bridge !== 'no') || num(t.layer) > 0 ? 1 : 0, t.railway === 'tram' ? 1 : 0, l.flatMap((p) => p.map(q))])
    }
    if (t.barrier === 'city_wall') for (const l of clipLine(line(e), h)) walls.push(l.flatMap((p) => p.map(q)))
    if (t.man_made === 'pier') {
      const l = line(e)
      if (l.length > 3 && Math.hypot(l[0][0] - l.at(-1)[0], l[0][1] - l.at(-1)[1]) < 0.05) piers.push(...rings(cut([[l]])).map((p) => p[0]))
      else for (const c of clipLine(l, h)) piers.push({ w: q(num(t.width) || 2.5), l: c.flatMap((p) => p.map(q)) })
    }
  }
  if (T.woods) {
    // 산속 절처럼 숲이 덜 그려진 곳은 건물 둘레만 비우고 나머지를 숲으로 채운다
    const yard = buildings.map((b) => { const f = b[4][0]; const [x, y] = [0, 1].map((k) => f.filter((_, i) => i % 2 === k).map((v) => v / 10)); const m = T.woods; return [[[Math.min(...x) - m, Math.min(...y) - m], [Math.max(...x) + m, Math.min(...y) - m], [Math.max(...x) + m, Math.max(...y) + m], [Math.min(...x) - m, Math.max(...y) + m]]] })
    const rest = pc.difference([[[-h, -h], [h, -h], [h, h], [-h, h]]], ...yard)
    for (let i = green.length; i--;) if (green[i][0] === 'wood') green.splice(i, 1)
    for (const p of rings(rest.filter((p) => area(p[0]) > 60))) green.push(['wood', p])
  }
  const coast = els.filter((e) => e.tags?.natural === 'coastline').map(line)
  if (coast.length) water.push(...sea(coast, h, T.isle))
  const wet = water.length ? rings(pc.union(water)) : []
  // 호수를 품은 공원은 물 자리를 도려낸다
  const lakes = T.lake ? pc.union(water) : []
  if (lakes.length) for (const g of green.splice(0)) {
    const back = g[1].map((r) => r.reduce((o, v, i) => (i % 2 ? o.at(-1).push(v / 10) : o.push([v / 10]), o), []))
    for (const p of rings(pc.difference([back], lakes))) green.push([g[0], p])
  }
  const marks = MARKS[T.id].split(' ').flatMap((m) => {
    const [label, name = label] = m.replaceAll('?', ' ').split('=')
    const same = els.filter((e) => (e.tags?.name === name || e.tags?.['name:ko'] === name) && !e.tags.highway)
    const spots = same.flatMap((e) => cut(e.type === 'relation' && !e.members ? [] : polys(e))).sort((a, b) => area(b[0]) - area(a[0]))
    const node = same.find((e) => e.type === 'node')
    const p = spots[0] ? mid(spots[0][0].slice(1)) : node ? xy(node) : null
    if (!p || Math.max(...p.map(Math.abs)) > h * 0.97) { console.log(`  이름표 없음: ${T.name} ${label}`); return [] }
    // 이름난 건물이 조각(building:part)으로만 들어오면 이름이 빠진다. 그 바닥 안에 선 조각에 이름표의 이름을 준다. 공원이나 시장처럼 터에 붙은 이름은 건물에 주지 않는다
    const at = [q(p[0]), q(p[1])]
    const own = same.filter(({ tags: t }) => t.building || t['building:part'] || t.historic === 'castle' || !t.landuse && !t.leisure && (t.natural ?? 'stone') === 'stone' && (t.man_made || t.historic || t.tourism === 'hotel'))
    const on = buildings.filter((b) => inside(at, pairs(b[4][0])))
    // 탑을 자료 대신 따로 돌려 세운 곳은 남은 조각이 아래채뿐이라 탑 이름을 주지 않는다
    const spun = T.turns?.some(([x, y, r]) => Math.hypot(p[0] - x, p[1] - y) < r)
    if (own.length && !spun && on.every((b) => b.length === 5)) {
      const floors = own.flatMap((e) => (e.type === 'node' || e.type === 'relation' && !e.members ? [] : polys(e)))
      const within = buildings.filter((b) => b.length === 5 && floors.some((f) => inside(heart(b), f[0]) && !f.slice(1).some((o) => inside(heart(b), o))))
      for (const b of new Set([...on, ...within])) if (b[3] !== 'rock' || !T.rock && !T.castle) b.push(label)
    }
    return [[label, ...at]]
  })
  const crowns = buildings.flatMap((b, i) => (caps.has(b) ? [[i, ...caps.get(b)]] : []))
  if (T.rock) for (let i = trees.length; i--;) if (inside(trees[i].map((v) => v / 10), T.rock[1])) trees.splice(i, 1)
  // 건물 안에 적힌 나무는 지붕을 뚫고 나온다
  const loops = buildings.filter((b) => b[1] === 0 && b[3] !== 'roof').map((b) => b[4].map((f) => f.reduce((o, v, i) => (i % 2 ? o.at(-1).push(v) : o.push([v]), o), [])))
  const spans = loops.map(([f]) => [Math.min(...f.map((p) => p[0])), Math.max(...f.map((p) => p[0]))])
  for (let i = trees.length; i--;) if (loops.some((l, k) => spans[k][0] < trees[i][0] && spans[k][1] > trees[i][0] && inside(trees[i], l[0]) && !l.slice(1).some((o) => inside(trees[i], o)))) trees.splice(i, 1)
  const out = { id: T.id, name: T.name, half: h * 10, buildings, ...(crowns.length && { crowns }), water: wet, green, plaza, roads, trees, walls, piers, marks, ...(mounds.length && { mounds }), ...(T.turns && { turns: T.turns.map(([x, y, , , l, lean]) => [q(x), q(y), l.map(([r, h, c]) => [q(r), q(h), c]), ...(lean ? [lean] : [])]) }), ...(mills.length && { turns: towers, mills }), ...(rails.length && { rails }), ...(T.sails && { sails: sails() }), ...(T.wheels && { wheels: T.wheels.map(([x, y, a, r, y0]) => [q(x), q(y), +((a * Math.PI) / 180).toFixed(3), q(r), q(y0)]) }), ...(T.hangs && { hangs: T.hangs.map((g) => [...g.slice(0, 7).map(q), g[7]]) }), ...(T.arch && { arch: T.arch.map(q) }) }
  writeFileSync(`public/data/${T.id}.json`, JSON.stringify(out))
  console.log(T.name, `건물 ${buildings.length}(높이 어림 ${guessed}) 물 ${wet.length} 풀 ${green.length} 길 ${roads.length} 나무 ${trees.length} 담 ${walls.length} 잔교 ${piers.length} 철길 ${rails.length}`, (JSON.stringify(out).length / 1024).toFixed(0) + 'KB')
}

// 「키 재기」: 위에서 만든 동네의 이름난 높은 건물만 데려와 한 판에 같은 크기로 세운다. 자리와 공원은 지어낸 것이다
// [동네, 가운데 x, y, 반지름(m), 이름, 새 자리 x, y]
// 딸려 온 이웃 건물. 탑에 닿아 있어도 탑 이름으로 부르지 않는다
const NEXT_DOOR = /Týnská fara|U Bílého jednorožce|U Černého slona|Şehzadeler Türbesi/
const TALL = [
  ['taipei', 31, -93, 40, '타이베이101', -410, 385], ['kualalumpur', -79, 97, 95, '페트로나스트윈타워', -215, 385], ['dubai', -137, 79, 80, '부르즈할리파', 10, 385], ['jamsil', 150, 126, 50, '롯데월드타워', 215, 385], ['chicago', -321, -514, 60, '윌리스타워', 400, 385],
  ['hongkong', 131, 256, 45, '홍콩국제금융센터', -410, 140], ['haeundae', 543, -65, 45, '해운대엘시티', -205, 140], ['timessquare', 129, -179, 60, '뱅크오브아메리카타워', 0, 140], ['yeouido', -399, -66, 60, '파크원', 205, 140], ['london', -528, -157, 60, '더샤드', 410, 140],
  ['songdo', 504, -360, 45, '포스코타워', -400, -95], ['eiffel', -37, 29, 75, '에펠탑', -190, -95], ['sf', -335, -37, 40, '트랜스아메리카피라미드', 20, -95], ['fukuoka', -2, 41, 40, '후쿠오카타워', 215, -95], ['nampo', 157, 311, 30, '부산타워', 400, -95],
  ['rome', 74, -18, 100, '콜로세움', -385, -355], ['istanbul', 196, 122, 70, '아야소피아', -150, -355], ['prague', 546, 77, 50, '틴성당', 60, -355], ['london', 260, -41, 70, '타워브리지', 245, -355], ['gwanghwamun', -15, 159, 30, '광화문', 415, -355],
]
{
  const [h, buildings, marks, holes, trees] = [520, [], [], [], []]
  const round = (x, y, r, n = 28) => Array.from({ length: n + 1 }, (_, i) => [x + r * Math.cos((i / n) * 2 * Math.PI), y + r * Math.sin((i / n) * 2 * Math.PI)])
  const flat = (r) => r.slice(0, -1).flatMap((p) => p.map((v) => Math.round(v * 10)))
  for (const [id, cx, cy, r, label, X, Y] of TALL) {
    const own = JSON.parse(readFileSync(`public/data/${id}.json`, 'utf8')).buildings.filter((b) => b[4][0].every((v, i) => Math.abs(v - (i % 2 ? cy : cx) * 10) < r * 10))
    const top = Math.max(...own.map((b) => b[0]))
    const move = (p) => p.map((v, i) => Math.round(v + (i % 2 ? Y - cy : X - cx) * 10))
    // 탑의 조각은 가장 높은 조각과 한가운데 조각에서 시작해 맞닿은 것을 따라 모은다. 떨어져 선 이웃은 이름 없이 둔다
    const box = own.map((b) => [0, 1].flatMap((k) => { const l = b[4][0].filter((_, i) => i % 2 === k); return [Math.min(...l) - 3, Math.max(...l) + 3] }))
    const mine = own.map((b) => !NEXT_DOOR.test(b[5] ?? '') && (b[0] === top || inside([cx * 10, cy * 10], pairs(b[4][0]))))
    for (let more = true; more;) {
      more = false
      own.forEach((b, i) => { if (!mine[i] && !NEXT_DOOR.test(b[5] ?? '') && box.some((o, k) => mine[k] && o[0] < box[i][1] && o[1] > box[i][0] && o[2] < box[i][3] && o[3] > box[i][2])) mine[i] = more = true })
    }
    buildings.push(...own.map((b, i) => [...b.slice(0, 4), b[4].map(move), ...(mine[i] ? [label] : [])]))
    marks.push([`${label} ${Math.round(top / 10)}m`, X * 10, Y * 10])
    holes.push([round(X, Y, r + 6)])
  }
  const lawn = [[-485, 275, 485, 485], [-485, 35, 485, 249], [-485, -202, 485, 9], [-485, -485, 485, -228]].map(([a, b, c, d]) => [[[a, b], [c, b], [c, d], [a, d], [a, b]]])
  const green = pc.difference(lawn, ...holes.map((p) => [p])).map((p) => ['park', p.map(flat)])
  for (const y of [474, 286, 238, 46, -2, -191, -239, -474]) for (let x = -474; x <= 474; x += 31.6) if (!holes.some(([r]) => Math.hypot(x - (r[0][0] + r[14][0]) / 2, y - r[0][1]) < (r[0][0] - r[14][0]) / 2 + 9)) trees.push([x * 10, y * 10])
  const road = (...p) => [160, 0, 'secondary', p.map((v) => v * 10)]
  const roads = [road(-520, 262, 520, 262), road(-520, 22, 520, 22), road(-520, -215, 520, -215), road(-502, -520, -502, 520), road(502, -520, 502, 520)]
  writeFileSync('public/data/tall.json', JSON.stringify({ id: 'tall', name: '키 재기', half: h * 10, buildings, water: [], green, plaza: holes.map((p) => p.map(flat)), roads, trees, walls: [], piers: [], marks }))
  console.log('키 재기', marks.map((m) => m[0]).join(', '))
}
