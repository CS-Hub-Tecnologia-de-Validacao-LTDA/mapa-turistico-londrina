// Oito variações instrumentais geradas no aparelho, sem amostras ou pedidos de rede.
// Cada compasso usa seis colcheias, com dois baixos e notas de cordas dedilhadas.
const acordes = [
  [38, 45, 54, 57, 64], [35, 42, 50, 57, 62], [31, 38, 47, 54, 59], [33, 40, 50, 52, 61],
  [40, 47, 55, 59, 62], [35, 42, 54, 57, 62], [31, 38, 50, 57, 59], [38, 45, 54, 61, 66],
];

export class Trilha {
  private contexto?: AudioContext;
  private agenda?: number;
  private passo = 0;
  private proxima = 0;
  cena = 0;

  async ligar() {
    const ctx = new AudioContext();
    this.contexto = ctx;
    await ctx.resume();
    if (this.contexto !== ctx) return;
    const saida = ctx.createGain();
    saida.gain.value = 0.28;
    saida.connect(ctx.destination);
    const eco = ctx.createDelay(1);
    eco.delayTime.value = 0.46;
    const retorno = ctx.createGain();
    retorno.gain.value = 0.19;
    eco.connect(retorno).connect(saida);
    retorno.connect(eco);
    const tocar = (midi: number, tempo: number, forca: number) => {
      for (const [fator, volume, duracao] of [[1,1,2.8],[2.001,0.28,1.1],[3.005,0.08,0.45]]) {
        const fonte = ctx.createOscillator();
        fonte.frequency.value = 440 * 2 ** ((midi - 69) / 12) * fator;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0, tempo);
        env.gain.linearRampToValueAtTime(forca * volume, tempo + 0.026);
        env.gain.exponentialRampToValueAtTime(0.0001, tempo + duracao);
        fonte.connect(env);
        env.connect(saida);
        env.connect(eco);
        fonte.start(tempo);
        fonte.stop(tempo + duracao + 0.04);
      }
    };
    this.proxima = ctx.currentTime + 0.03;
    const agendar = () => {
      if (this.proxima < ctx.currentTime) this.proxima = ctx.currentTime + 0.03;
      while (this.proxima < ctx.currentTime + 0.18) {
        const t = this.passo % 12;
        const acorde = acordes[(this.cena + Math.floor(this.passo / 24)) % acordes.length];
        const nota = [0, 2, 4, 1, 3, -1, 0, 3, 2, 1, 4, -1][t];
        if (nota >= 0) tocar(acorde[nota], this.proxima, nota < 2 ? 0.3 : 0.18);
        if (t === 0 || t === 8) tocar(acorde[t ? 2 : 3] + 12, this.proxima + 0.06, 0.08);
        this.proxima += 0.32;
        this.passo++;
      }
    };
    agendar();
    this.agenda = window.setInterval(agendar, 100);
  }

  parar() {
    window.clearInterval(this.agenda);
    if (this.contexto) void this.contexto.close();
    this.contexto = undefined;
    this.passo = 0;
  }
}
