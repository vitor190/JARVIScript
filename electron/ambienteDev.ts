// Configuração só do desenvolvimento (`npm run dev`): lê backend/.env, se existir.
// O app instalado ignora este arquivo: lá tudo se configura em Ajustes e a chave fica cifrada (safeStorage).
// A chave lida aqui só vai para a memória do backend; nunca é gravada, logada nem mostrada.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

export interface AmbienteDev {
  /** JARVIS_PASTA_DADOS: pasta do banco e dos demais dados, separada da do uso real. */
  pastaDados: string | null;
  /** OPENROUTER_CHAVE: usada no lugar da chave salva em Ajustes. */
  chave: string | null;
  /** OPENROUTER_MODELO: usado no lugar do modelo escolhido em Ajustes (só grátis; o backend confere). */
  modelo: string | null;
}

const VAZIO: AmbienteDev = { pastaDados: null, chave: null, modelo: null };

/** Lê `<raiz>/backend/.env`. Sem arquivo (ou ilegível), nada muda. Caminhos relativos partem da raiz do projeto. */
export function lerAmbienteDev(raiz: string): AmbienteDev {
  let conteudo: string;
  try {
    conteudo = readFileSync(path.join(raiz, 'backend', '.env'), 'utf8');
  } catch {
    return VAZIO;
  }
  const env = parseEnv(conteudo);
  const texto = (nome: string) => {
    const valor = env[nome]?.trim();
    return valor ? valor : null;
  };
  const pasta = texto('JARVIS_PASTA_DADOS');
  return {
    pastaDados: pasta ? path.resolve(raiz, pasta) : null,
    chave: texto('OPENROUTER_CHAVE'),
    modelo: texto('OPENROUTER_MODELO'),
  };
}
