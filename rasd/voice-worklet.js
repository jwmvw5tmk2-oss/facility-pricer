// المحادثة الصوتية: يحول صوت الميكروفون إلى PCM 16 بت بتردد 16 كيلوهرتز، كل 40 ملي ثانية (640 عينة) مع مستوى الصوت.
// نفس معالج WALAA AI: متوسط كل نافذة للتخفيض من تردد الجهاز إلى 16 كيلوهرتز.
class RasdPcm16 extends AudioWorkletProcessor {
  constructor() {
    super();
    this.r = sampleRate / 16000; this.need = this.r; this.acc = 0; this.cnt = 0;
    this.b = new Int16Array(640); this.n = 0; this.e = 0;
  }
  process(ins) {
    const x = ins[0] && ins[0][0];
    if (!x) return true;
    for (let i = 0; i < x.length; i++) {
      this.acc += x[i]; this.cnt++;
      if (this.cnt >= this.need) {
        let v = this.acc / this.cnt;
        this.need += this.r - this.cnt; this.acc = 0; this.cnt = 0;
        v = v < -1 ? -1 : v > 1 ? 1 : v;
        this.b[this.n++] = v < 0 ? v * 32768 : v * 32767;
        this.e += v * v;
        if (this.n === 640) {
          this.port.postMessage({ pcm: this.b, rms: Math.sqrt(this.e / 640) }, [this.b.buffer]);
          this.b = new Int16Array(640); this.n = 0; this.e = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('rasd-pcm16', RasdPcm16);
