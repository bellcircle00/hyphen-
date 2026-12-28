/* sound.js — 소리를 모두 코드로 만든다: 가이거 계수기, 사이렌, 방송 목소리, 발소리, 숨소리, 폭발음 */
(function () {
  'use strict';
  const Snd = window.Snd = {
    ctx: null, on: true, soft: false, // soft: '연출 차분하게'를 켜면 사이렌과 폭발음을 작게 한다
    click: null, noise: null, out: null, loops: [], breathAt: 0, inhale: false,
    start() {
      if (this.ctx || !this.on) return;
      try {
        const A = window.AudioContext || window.webkitAudioContext, c = this.ctx = new A(), r = c.sampleRate, b = this.click = c.createBuffer(1, 420, r), d = b.getChannelData(0), n = this.noise = c.createBuffer(1, r * 2, r), e = n.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 55); for (let i = 0; i < e.length; i++) e[i] = Math.random() * 2 - 1;
        const k = c.createDynamicsCompressor(); this.out = c.createGain(); this.out.connect(k); k.connect(c.destination);
      } catch (e) { this.ctx = null; }
    },
    ready() { return this.ctx && this.on; },
    toggle() { this.on = !this.on; if (this.on) { this.start(); if (this.ctx) this.ctx.resume(); } else { if (this.ctx) this.ctx.suspend(); this.hush(); } },
    /** 거친 소리 한 번: 잡음을 걸러 높낮이를 바꾼다 */
    burst(type, f0, f1, len, v, q, when) { if (!this.ready()) return; const c = this.ctx, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), a = c.currentTime + (when || 0); n.buffer = this.noise; f.type = type; f.Q.value = q || .8; f.frequency.setValueAtTime(f0, a); f.frequency.exponentialRampToValueAtTime(f1, a + len); g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(.0008, a + len); n.connect(f).connect(g).connect(this.out); n.start(a, Math.random()); n.stop(a + len + .02); },
    tick() { if (!this.ready()) return; const c = this.ctx, n = c.createBufferSource(), g = c.createGain(); n.buffer = this.click; g.gain.value = .32; n.connect(g).connect(this.out); n.start(); },
    tone(f, t, len, v) { if (!this.ready()) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain(), a = c.currentTime + t; o.frequency.setValueAtTime(f[0], a); o.frequency.linearRampToValueAtTime(f[1], a + len); g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(v, a + .05); g.gain.linearRampToValueAtTime(0, a + len); o.connect(g).connect(this.out); o.start(a); o.stop(a + len + .05); },
    stop() { [392, 330].forEach((f, i) => this.tone([f, f], i * .26, .28, .09)); }, ok() { this.tone([660, 660], 0, .12, .09); this.tone([990, 990], .13, .2, .09); }, ring() { for (let i = 0; i < 4; i++) this.tone([i % 2 ? 740 : 880, i % 2 ? 740 : 880], i * .16, .13, .07); },
    /** 계속 울리는 사이렌: 처음 몇 초는 크게, 그다음은 배경으로 작아진다. level이 높을수록 높고 빠르다 */
    siren(level) {
      this.quiet(); if (!this.ready()) return; const c = this.ctx, a = c.currentTime, o = c.createOscillator(), o2 = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), f = c.createBiquadFilter(), g = c.createGain(), hum = c.createBufferSource(), hf = c.createBiquadFilter(), hg = c.createGain();
      o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = [0, 430, 560, 640][level]; o2.frequency.value = o.frequency.value * 1.006; l.frequency.value = [0, .28, .34, .42][level]; lg.gain.value = [0, 90, 190, 270][level]; l.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = .7;
      const k = this.soft ? .35 : 1; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.075 * k, a + .8); g.gain.setValueAtTime(.075 * k, a + 4); g.gain.linearRampToValueAtTime((.014 + level * .002) * k, a + 8); o.connect(f); o2.connect(f); f.connect(g).connect(this.out);
      hum.buffer = this.noise; hum.loop = true; hf.type = 'lowpass'; hf.frequency.value = 130 + level * 40; hg.gain.value = .1 + level * .05; hum.connect(hf).connect(hg).connect(this.out); // 낮게 깔리는 울림
      for (const x of [o, o2, l, hum]) { x.start(); this.loops.push(x); }
    },
    quiet() { for (const x of this.loops) try { x.stop(); } catch (e) { /* 이미 멈춤 */ } this.loops = []; this.hush(); },
    /** 폭발과 흔들림 */
    boom(p) { if (this.soft) p *= .25; this.burst('lowpass', 240, 32, 2.6, 1.5 * p, .5); this.burst('lowpass', 900, 90, .5, .8 * p, .5); this.burst('bandpass', 2400, 500, 1.5, .14 * p, .7, .25); this.tone([72, 26], 0, 1.4, .5 * p); },
    spark(v) { for (let i = 0; i < 4; i++) this.burst('highpass', 3200, 5200, .05, .2 * v, 1, i * .07 + Math.random() * .04); },
    step(inside, v) { this.burst('lowpass', inside ? 620 : 420, 110, .1, 1.1 * v, .8); this.burst('bandpass', inside ? 2100 : 1500, 900, .05, .3 * v, 1.2); },
    /** 뛸수록 거칠어지는 숨소리 */
    body(t, run) {
      if (!this.ready()) return; const e = run * .7;
      if (e > .12 && t > this.breathAt) { this.inhale = !this.inhale; const len = .62 - .22 * e; this.breathAt = t + len + (this.inhale ? .03 : .12); this.burst('bandpass', this.inhale ? 1500 : 900, this.inhale ? 2300 : 520, len, (this.inhale ? .035 : .055) * (.4 + e), 1.1); }
    },
    /** 방송과 외침을 한국어 목소리로 읽는다. 기기에 한국어 목소리가 없으면 글자만 나온다 */
    voice(text, near) { try { const q = window.speechSynthesis; if (!q || !this.on) return; const v = q.getVoices().find(x => /^ko/i.test(x.lang)); if (!v) return; const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = near ? 1.3 : 1.18; u.pitch = near ? 1.15 : .85; u.volume = near ? .8 : 1; q.cancel(); q.speak(u); } catch (e) { /* 목소리 없이 진행 */ } },
    /** 훈련을 잠깐 멈춘 동안 모든 소리를 멈췄다가, 다시 하면 그 자리부터 잇는다 */
    hold(stop) { try { if (this.ctx && this.on) this.ctx[stop ? 'suspend' : 'resume'](); if (window.speechSynthesis) window.speechSynthesis[stop ? 'pause' : 'resume'](); } catch (e) { /* 무시 */ } },
    hush() { try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* 무시 */ } },
    radio() { this.burst('highpass', 2600, 1800, .09, .12, .8); }
  };
  try { if (window.speechSynthesis) window.speechSynthesis.getVoices(); } catch (e) { /* 무시 */ } // 목소리 목록을 미리 부른다
})();
