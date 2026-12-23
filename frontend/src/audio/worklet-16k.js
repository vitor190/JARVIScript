// AudioWorklet do microfone (seção 5.4): reamostra para 16 kHz, converte para PCM 16 bits mono
// e entrega à tela quadros de 100 ms. Roda na thread de áudio: a tela nunca congela por causa dele.
const TAXA_SAIDA = 16000;
const AMOSTRAS_POR_QUADRO = 1600; // 100 ms

class Jarvis16k extends AudioWorkletProcessor {
  constructor() {
    super();
    // `sampleRate` é a taxa do AudioContext (global do escopo do worklet).
    this.passo = sampleRate / TAXA_SAIDA;
    this.posicao = 0; // posição fracionária da próxima amostra de saída, no bloco atual
    this.quadro = new Int16Array(AMOSTRAS_POR_QUADRO);
    this.usadas = 0;
  }

  emitir(valor) {
    const v = Math.max(-1, Math.min(1, valor));
    this.quadro[this.usadas++] = v < 0 ? v * 0x8000 : v * 0x7fff;
    if (this.usadas === AMOSTRAS_POR_QUADRO) {
      this.port.postMessage(this.quadro.buffer, [this.quadro.buffer]);
      this.quadro = new Int16Array(AMOSTRAS_POR_QUADRO);
      this.usadas = 0;
    }
  }

  process(entradas) {
    const canais = entradas[0];
    if (!canais || canais.length === 0) return true;
    const n = canais[0].length;
    // Mono: média dos canais.
    const mono = new Float32Array(n);
    for (const canal of canais) for (let i = 0; i < n; i++) mono[i] += canal[i] / canais.length;

    if (this.passo === 1) {
      for (let i = 0; i < n; i++) this.emitir(mono[i]);
      return true;
    }
    // Reamostragem linear; ao reduzir a taxa, cada saída é a média da janela que ela cobre (evita serrilhado).
    while (this.posicao < n) {
      const i = Math.floor(this.posicao);
      let valor;
      if (this.passo > 1) {
        const fim = Math.min(n, Math.floor(this.posicao + this.passo));
        let soma = 0;
        let conta = 0;
        for (let k = i; k < fim; k++) {
          soma += mono[k];
          conta++;
        }
        valor = conta > 0 ? soma / conta : mono[i];
      } else {
        const t = this.posicao - i;
        const b = i + 1 < n ? mono[i + 1] : mono[i];
        valor = mono[i] * (1 - t) + b * t;
      }
      this.emitir(valor);
      this.posicao += this.passo;
    }
    this.posicao -= n;
    return true;
  }
}

registerProcessor('jarvis-16k', Jarvis16k);
