// backup-orcamentos.js — Vidraceiro
// Exportação/importação de backup dos orçamentos em JSON versionado.
// Sem dependências. Funciona como módulo ES ou script comum
// (nesse caso expõe window.OrcaVidroBackup).
//
// Integração mínima:
//   import { exportarBackup, importarBackup, textoUltimoBackup } from './backup-orcamentos.js';
//   // exportar: passe a lista atual de orçamentos
//   await exportarBackup(await listarOrcamentos());
//   // importar: passe o arquivo escolhido, a lista atual e como gravar o resultado
//   await importarBackup(arquivo, {
//     existentes: await listarOrcamentos(),
//     aplicar: async (listaFinal) => { await salvarTodosOrcamentos(listaFinal); renderizar(); },
//   });

const APP_ID = 'orcavidro';
const TIPO_BACKUP = 'backup-orcamentos';
const VERSAO_FORMATO_ATUAL = 1;
const CHAVE_ULTIMO_BACKUP = 'orcavidro5min.ultimoBackup';

export const TEXTOS = {
  exportar: 'Exportar backup',
  importar: 'Importar backup',
  ultimoBackupNunca: 'Último backup: nunca. Exporte um backup para não perder seus orçamentos.',
  ultimoBackupEm: (dataTexto) => `Último backup: ${dataTexto}.`,
  exportado: 'Backup pronto. Guarde o arquivo em um lugar seguro, como seu WhatsApp, e-mail ou Drive.',
  exportacaoCancelada: 'Exportação cancelada. Nenhum backup foi feito.',
  arquivoInvalido: 'Este arquivo não é um backup válido do Vidraceiro. Nada foi alterado.',
  versaoNovaDemais: 'Este backup foi feito por uma versão mais nova do app. Atualize o Vidraceiro e tente de novo. Nada foi alterado.',
  confirmarImportacao: ({ total, dataTexto, existentes }) =>
    `Importar ${total} orçamento(s) do backup de ${dataTexto}?\n\n` +
    `Você já tem ${existentes} orçamento(s) neste aparelho. ` +
    'Orçamentos com o mesmo código serão atualizados pela versão do backup; os demais serão mantidos.',
  importado: ({ adicionados, atualizados, mantidos }) =>
    `Backup importado: ${adicionados} novo(s), ${atualizados} atualizado(s), ${mantidos} mantido(s).`,
  importacaoCancelada: 'Importação cancelada. Nada foi alterado.',
};

function agoraISO() {
  return new Date().toISOString();
}

function gerarId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'orc-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function ehObjetoSimples(valor) {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

// Normaliza um orçamento sem conhecer o esquema completo do app:
// garante id em texto e preserva todos os outros campos como estão.
function normalizarOrcamento(item) {
  const copia = { ...item };
  copia.id = copia.id != null && String(copia.id).trim() !== '' ? String(copia.id) : gerarId();
  return copia;
}

export function criarBackup(orcamentos, extras = {}) {
  if (!Array.isArray(orcamentos)) throw new TypeError('orcamentos precisa ser uma lista');
  const lista = orcamentos.map(normalizarOrcamento);
  return {
    app: APP_ID,
    tipo: TIPO_BACKUP,
    versaoFormato: VERSAO_FORMATO_ATUAL,
    exportadoEm: agoraISO(),
    totalOrcamentos: lista.length,
    orcamentos: lista,
    ...extras,
  };
}

function nomeArquivoBackup(data = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const carimbo =
    `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}` +
    `-${pad(data.getHours())}${pad(data.getMinutes())}`;
  return `vidraceiro-teste5min-backup-${carimbo}.json`;
}

export function registrarUltimoBackup(quandoISO = agoraISO()) {
  try {
    localStorage.setItem(CHAVE_ULTIMO_BACKUP, quandoISO);
  } catch (_) {
    // Sem localStorage disponível, o backup em si continua válido.
  }
  return quandoISO;
}

export function lerUltimoBackup() {
  try {
    return localStorage.getItem(CHAVE_ULTIMO_BACKUP);
  } catch (_) {
    return null;
  }
}

export function formatarDataHora(iso) {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return 'data desconhecida';
  return data.toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export function textoUltimoBackup() {
  const ultimo = lerUltimoBackup();
  return ultimo ? TEXTOS.ultimoBackupEm(formatarDataHora(ultimo)) : TEXTOS.ultimoBackupNunca;
}

// Compartilha o arquivo pelo menu do celular quando possível;
// senão, baixa o arquivo. Só registra "último backup" se não cancelar.
export async function exportarBackup(orcamentos, extras = {}) {
  const backup = criarBackup(orcamentos, extras);
  const conteudo = JSON.stringify(backup, null, 2);
  const nome = nomeArquivoBackup(new Date(backup.exportadoEm));
  const arquivo = new File([conteudo], nome, { type: 'application/json' });

  if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
    try {
      await navigator.share({
        files: [arquivo],
        title: 'Backup do Vidraceiro',
        text: `Backup com ${backup.totalOrcamentos} orçamento(s), de ${formatarDataHora(backup.exportadoEm)}.`,
      });
    } catch (erro) {
      if (erro && erro.name === 'AbortError') {
        return { ok: false, cancelado: true, mensagem: TEXTOS.exportacaoCancelada };
      }
      throw erro;
    }
    registrarUltimoBackup(backup.exportadoEm);
    return { ok: true, metodo: 'compartilhar', nomeArquivo: nome, backup, mensagem: TEXTOS.exportado };
  }

  const url = URL.createObjectURL(arquivo);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  registrarUltimoBackup(backup.exportadoEm);
  return { ok: true, metodo: 'baixar', nomeArquivo: nome, backup, mensagem: TEXTOS.exportado };
}

// Aceita também o formato antigo (versão 0): uma lista pura de orçamentos.
export function migrarBackup(dados) {
  if (Array.isArray(dados)) {
    return {
      app: APP_ID,
      tipo: TIPO_BACKUP,
      versaoFormato: VERSAO_FORMATO_ATUAL,
      exportadoEm: null,
      totalOrcamentos: dados.length,
      orcamentos: dados,
      migradoDe: 0,
    };
  }
  return dados;
}

export function validarBackup(dadosBrutos) {
  const erros = [];
  const dados = migrarBackup(dadosBrutos);

  if (!ehObjetoSimples(dados)) {
    return { ok: false, erros: ['O arquivo não contém um backup.'], backup: null };
  }
  if (dados.app !== APP_ID || dados.tipo !== TIPO_BACKUP) {
    erros.push('O arquivo não é um backup do Vidraceiro.');
  }
  if (typeof dados.versaoFormato !== 'number') {
    erros.push('O backup não informa a versão do formato.');
  } else if (dados.versaoFormato > VERSAO_FORMATO_ATUAL) {
    return { ok: false, versaoNovaDemais: true, erros: [TEXTOS.versaoNovaDemais], backup: null };
  }
  if (!Array.isArray(dados.orcamentos)) {
    erros.push('O backup não contém a lista de orçamentos.');
  }

  if (erros.length > 0) return { ok: false, erros, backup: null };

  const idsVistos = new Set();
  const orcamentos = [];
  for (const item of dados.orcamentos) {
    if (!ehObjetoSimples(item)) {
      return { ok: false, erros: ['Há um orçamento inválido dentro do backup.'], backup: null };
    }
    const normalizado = normalizarOrcamento(item);
    if (idsVistos.has(normalizado.id)) {
      return { ok: false, erros: [`Há orçamentos repetidos no backup (código ${normalizado.id}).`], backup: null };
    }
    idsVistos.add(normalizado.id);
    orcamentos.push(normalizado);
  }

  return {
    ok: true,
    erros: [],
    backup: {
      ...dados,
      versaoFormato: VERSAO_FORMATO_ATUAL,
      totalOrcamentos: orcamentos.length,
      orcamentos,
    },
  };
}

// Mescla por id: quem está no backup entra/atualiza; o resto fica.
// Em modo "substituir", o resultado é só o conteúdo do backup.
export function mesclarOrcamentos(existentes, importados, modo = 'mesclar') {
  const atuais = (existentes || []).map(normalizarOrcamento);
  const novos = (importados || []).map(normalizarOrcamento);

  if (modo === 'substituir') {
    return {
      listaFinal: novos,
      adicionados: novos.length,
      atualizados: 0,
      mantidos: 0,
      removidos: atuais.length,
    };
  }

  const porId = new Map(atuais.map((item) => [item.id, item]));
  let adicionados = 0;
  let atualizados = 0;
  for (const item of novos) {
    if (porId.has(item.id)) atualizados += 1;
    else adicionados += 1;
    porId.set(item.id, item);
  }
  const listaFinal = [...porId.values()];
  return {
    listaFinal,
    adicionados,
    atualizados,
    mantidos: listaFinal.length - adicionados - atualizados,
    removidos: 0,
  };
}

// Fluxo completo de importação a partir de um <input type="file">.
// confirmar(resumo) pode ser síncrono ou assíncrono; padrão: window.confirm.
// aplicar(listaFinal, resumo) é quem grava no IndexedDB e atualiza a tela.
export async function importarBackup(arquivo, { existentes = [], aplicar, confirmar, modo = 'mesclar' } = {}) {
  if (!arquivo) return { ok: false, cancelado: true, mensagem: TEXTOS.importacaoCancelada };
  if (typeof aplicar !== 'function') throw new TypeError('importarBackup precisa da função aplicar(listaFinal)');

  let dados;
  try {
    dados = JSON.parse(await arquivo.text());
  } catch (_) {
    return { ok: false, mensagem: TEXTOS.arquivoInvalido };
  }

  const validacao = validarBackup(dados);
  if (!validacao.ok) {
    return {
      ok: false,
      versaoNovaDemais: Boolean(validacao.versaoNovaDemais),
      mensagem: validacao.versaoNovaDemais ? TEXTOS.versaoNovaDemais : TEXTOS.arquivoInvalido,
      erros: validacao.erros,
    };
  }

  const { backup } = validacao;
  const resumoPrevio = {
    total: backup.orcamentos.length,
    dataTexto: backup.exportadoEm ? formatarDataHora(backup.exportadoEm) : 'data desconhecida',
    existentes: existentes.length,
    modo,
  };
  const perguntar = confirmar || ((resumo) => window.confirm(TEXTOS.confirmarImportacao(resumo)));
  const aceitou = await perguntar(resumoPrevio);
  if (!aceitou) return { ok: false, cancelado: true, mensagem: TEXTOS.importacaoCancelada };

  const resultado = mesclarOrcamentos(existentes, backup.orcamentos, modo);
  await aplicar(resultado.listaFinal, resultado);
  return { ok: true, ...resultado, mensagem: TEXTOS.importado(resultado) };
}

const api = {
  TEXTOS,
  criarBackup,
  exportarBackup,
  importarBackup,
  validarBackup,
  migrarBackup,
  mesclarOrcamentos,
  lerUltimoBackup,
  registrarUltimoBackup,
  textoUltimoBackup,
  formatarDataHora,
};

if (typeof window !== 'undefined') window.OrcaVidroBackup = api;
export default api;
