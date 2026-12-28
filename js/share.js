/* share.js — 결과 카드. 단계, 별, 받은 가상 선량을 그림 한 장으로 만들어 보내거나 저장한다.
   이름 같은 개인정보는 넣지 않는다. 그림에는 훈련·가상 값이라는 표시를 늘 함께 넣는다. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), Share = window.Share = {}, FONT = '"Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR","Malgun Gothic",sans-serif', W = 1080, H = 1350;
  const COLOR = { white: '#ffffff', blue: '#5ba0ff', red: '#ff5b4d' }, url = () => location.href.split('#')[0];
  /** 글을 너비에 맞춰 줄을 나누어 쓰고, 다음 줄의 높이를 돌려준다 */
  function lines(g, text, x, y, w, gap) { let line = ''; for (const word of text.split(' ')) { if (line && g.measureText(line + ' ' + word).width > w) { g.fillText(line, x, y); y += gap; line = word; } else line += (line ? ' ' : '') + word; } g.fillText(line, x, y); return y + gap; }
  /** 카드 그림. r은 { id 단계, stars 별, dose 받은 양(µSv), min 가상 시간(분) } */
  Share.draw = function (cv, r) {
    const c = App.data.scenario.stages[r.id], g = cv.getContext('2d'), put = (t, x, y, size, color, w, align) => { g.font = `${w || 700} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align || 'left'; g.fillText(t, x, y); }; cv.width = W; cv.height = H; g.textBaseline = 'alphabetic';
    g.fillStyle = '#101a20'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffd02e'; g.fillRect(0, 0, W, 84); put('훈련·교육용 · 실제 상황 아님', W / 2, 57, 38, '#17140a', 900, 'center');
    put('방사선 비상 대피 훈련', 80, 178, 44, '#edeae5', 700); put(c.name, 80, 312, 118, COLOR[r.id], 900);
    for (let i = 0; i < 3; i++) drawIcon(g, 'star', 76 + i * 128, 356, 116, i < r.stars ? '#ffd02e' : '#38474f'); put(`별 3개 중 ${r.stars}개`, 480, 432, 40, '#cfd9dd', 500);
    g.fillStyle = '#1b2830'; g.beginPath(); g.roundRect(64, 516, W - 128, 372, 26); g.fill(); put('받은 가상 선량', 108, 586, 38, '#cfd9dd', 500); put(Dose.text(r.dose), 108, 706, 112, '#ffffff', 900); put('= ' + Dose.xray(r.dose), 108, 776, 44, '#ffb59a', 700); put(`가상 시간 ${r.min}분 동안. 게임용으로 정한 값이며 실제 사고의 값이 아니다.`, 108, 844, 30, '#b9c6cc', 500);
    put('이번에 알아 둔 것', 80, 962, 38, '#c9ffdb', 700); g.font = `500 40px ${FONT}`; g.fillStyle = '#edeae5'; lines(g, c.learned[0][0], 80, 1024, W - 160, 58);
    g.fillStyle = 'rgba(176,212,228,.3)'; g.fillRect(80, 1206, W - 160, 2); put('한양대학교 원자력공학과 동아리 HYPHEN', 80, 1258, 32, '#cfd9dd', 500); put(url().replace(/^https?:\/\//, '').replace(/\/$/, ''), 80, 1308, 34, '#ffffff', 700);
  };
  const text = r => `방사선 비상 대피 훈련 — ${App.data.scenario.stages[r.id].name} 별 ${r.stars}/3, 받은 가상 선량 ${Dose.text(r.dose)}(${Dose.xray(r.dose)}). 훈련·교육용이며 실제 상황이 아니다.\n${url()}`;
  /** 카드 창을 연다. 휴대폰에서는 공유 창으로 보내고, 안 되는 기기에서는 그림으로 저장한다 */
  Share.open = async function (r) {
    const d = $('share'); d.innerHTML = `<h2 id="shareT">결과 카드</h2><canvas id="sCard" role="img" aria-label="${App.esc(text(r).split('\n')[0])}"></canvas><p class="cite">이름은 넣지 않는다. 받은 양은 게임용 가상 값이라고 그림에도 적혀 있다.</p><div class="row"><button class="main" type="button" id="sSend">보내기</button><button class="pill" type="button" id="sSave">그림 저장</button><button class="pill" type="button" id="sText">글로 복사</button><button class="pill" type="button" id="sClose">닫기</button></div><p class="cite" id="sMsg" role="status"></p>`;
    d.showModal(); const cv = $('sCard'), msg = t => $('sMsg').textContent = t; try { await document.fonts.load(`900 40px ${FONT}`, '방사선별'); } catch (e) { /* 기본 글꼴로 그린다 */ } Share.draw(cv, r);
    const blob = await new Promise(ok => cv.toBlob(ok, 'image/png')), file = new File([blob], `hyphen-${r.id}.png`, { type: 'image/png' }), can = !!(navigator.canShare && navigator.canShare({ files: [file] })); $('sSend').hidden = !can; if (!can) $('sSave').className = 'main';
    $('sSend').onclick = async () => { try { await navigator.share({ files: [file], text: text(r) }); } catch (e) { if (e.name !== 'AbortError') msg('보내지 못했습니다. 그림을 저장해서 보내 주세요.'); } };
    $('sSave').onclick = () => { Share.save(blob, file.name); msg('그림을 저장했습니다. 저장되지 않으면 그림을 길게 누르거나 오른쪽 버튼으로 저장하세요.'); };
    $('sText').onclick = async () => { try { await navigator.clipboard.writeText(text(r)); msg('복사했습니다.'); } catch (e) { msg(text(r)); } }; $('sClose').onclick = () => d.close();
  };
  /** 파일로 저장한다(결과 카드와 설문 CSV가 함께 쓴다) */
  Share.save = function (blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
})();
