// Arquivos auxiliares do reconhecedor (seção 5.4): o `bpeVocab`, gerado a partir do `tokens.txt` do modelo,
// e o `hotwordsFile` com o nome do Jarvis. Sem o bpeVocab, a hotword não pode ser escrita como palavra.

/**
 * Cada linha `<token> <n>` do tokens.txt vira `<token>\t-<n>`, sem o `<blk>`.
 * Corta no **último** espaço, porque há tokens que contêm espaço.
 */
export function gerarBpeVocab(tokens: string): string {
  const linhas: string[] = [];
  for (const bruta of tokens.split(/\r?\n/)) {
    const linha = bruta.replace(/\r$/, '');
    if (linha.trim() === '') continue;
    const espaco = linha.lastIndexOf(' ');
    if (espaco <= 0) continue;
    const token = linha.slice(0, espaco);
    const numero = linha.slice(espaco + 1).trim();
    if (token === '<blk>' || !/^\d+$/.test(numero)) continue;
    linhas.push(`${token}\t-${numero}`);
  }
  return linhas.join('\n') + '\n';
}

/** O conteúdo do hotwordsFile: uma linha com o nome. */
export const HOTWORDS = 'Jarvis\n';
