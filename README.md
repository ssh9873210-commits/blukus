# BLUKUS

블록을 회전·뒤집어 제시된 그림을 빈틈없이 채우는 웹 퍼즐 게임.

## 실행
빌드 과정 없음. `index.html`을 브라우저로 열거나 정적 서버로 띄우면 된다.

```bash
python3 -m http.server 8000
```

개발용: `index.html?round=12` 처럼 열면 해당 라운드부터 시작.

## 규칙
- 1~5칸짜리 블록 21종 중 그림에 필요한 블록 + 여분 2~4개가 주어진다. 각 블록은 한 번씩만 사용, 남아도 된다.
- 정답 배치는 정해져 있지 않다. 그림 칸을 빈틈없이 채우면 어떤 배치든 완성.
- 힌트(H): 예시 풀이의 블록 하나를 제자리에 놓아준다. 게임 전체에서 3번 (`HINTS_PER_GAME`).
- 90도 회전(R / 휠 / 우클릭)과 뒤집기(F) 가능.
- 제한시간 안에 그림을 모두 채우면 다음 라운드. 총 30라운드.
- 시작 화면 랭킹에 닉네임과 도달 라운드 표시 (힌트 사용은 불이익 없음) (현재는 브라우저 localStorage 저장).

## 구조
- `js/pieces.js` 블록 정의와 회전/뒤집기
- `js/puzzles.js` 라운드 데이터 (자동 생성)
- `js/ranking.js` 랭킹 저장소
- `js/game.js` 게임 로직과 화면
- `tools/generate-puzzles.js` 그림(ASCII)이 풀리는지 예시해를 찾아 확인하고 `js/puzzles.js` 생성

## 퍼즐 추가/수정
`tools/generate-puzzles.js`의 `PICTURES`에서 그림을 고친 뒤:

```bash
node tools/generate-puzzles.js
```
