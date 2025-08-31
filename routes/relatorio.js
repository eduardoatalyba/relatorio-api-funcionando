// routes/relatorio.js
const express = require('express');
const router = express.Router();
const relatorioServicoEmbarque = require('../services/relatorioServicoEmbarque');
const client = require('../db');

// Rota: Relatório de Embarque com filtros
router.get('/embarque', async (req, res) => {
  try {
    const filtros = {
      dataDe: req.query.dataDe,
      dataAte: req.query.dataAte,
      viagem: req.query.viagem ? parseInt(req.query.viagem, 10) : undefined
    };
    const resultado = await relatorioServicoEmbarque.buscar(filtros);
    res.json(resultado);
  } catch (error) {
    console.error('Erro no relatório de embarque:', error);
    res.status(500).json({ error: 'Erro ao gerar relatório' });
  }
});

// Rota: Lista de navios (para dropdown)
router.get('/navios', async (req, res) => {
  try {
    const result = await client.query(`
      SELECT id, nome FROM navio ORDER BY nome
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Erro ao buscar navios:', error);
    res.status(500).json({ error: 'Erro ao buscar navios' });
  }
});

// Rota: Dashboard por Período (totais + detalhamento por porão)
router.get('/dashboard-periodo', async (req, res) => {
  const { data, viagem, periodo } = req.query;
  if (!data || !viagem || !periodo) {
    return res.status(400).json({ error: 'Parâmetros ausentes' });
  }

  const periodos = {
    P1: { inicio: '07:00:00', fim: '13:00:00' },
    P2: { inicio: '13:00:00', fim: '19:00:00' },
    P3: { inicio: '19:00:00', fim: '01:00:00' },
    P4: { inicio: '01:00:00', fim: '07:00:00' }
  };
  const { inicio, fim } = periodos[periodo];

  function diaSeguinte(isoDate) {
    const d = new Date(isoDate);
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  }

  let dataInicio, dataFim;
  if (periodo === 'P3') {
    dataInicio = `${data} ${inicio}`;
    dataFim    = `${diaSeguinte(data)} ${fim}`;
  } else if (periodo === 'P4') {
    const next = diaSeguinte(data);
    dataInicio = `${next} ${inicio}`;
    dataFim    = `${next} ${fim}`;
  } else {
    dataInicio = `${data} ${inicio}`;
    dataFim    = `${data} ${fim}`;
  }

  try {
    const filtros = {
      dataDe: dataInicio,
      dataAte: dataFim,
      viagem: parseInt(viagem, 10)
    };
    const dados = await relatorioServicoEmbarque.buscar(filtros);

    // Totais gerais
    const trafegos = new Set();
    let quantidade = 0;
    let peso = 0;
    for (const item of dados) {
      if (item["Trafego Protocolo"]) trafegos.add(item["Trafego Protocolo"]);
      quantidade += parseFloat(item["In Period"]       || 0);
      peso       += parseFloat(item["GrossWeight In Period"] || 0);
    }

    // Agrupamento por porão
    const poroesMap = {};
    for (const item of dados) {
      const porao = item["Porão"] || item.porao || '—';
      if (!poroesMap[porao]) poroesMap[porao] = { quantidade: 0, peso: 0 };
      poroesMap[porao].quantidade += parseFloat(item["In Period"]       || 0);
      poroesMap[porao].peso       += parseFloat(item["GrossWeight In Period"] || 0);
    }
    const poroes = Object.entries(poroesMap).map(([porao, vals]) => ({
      porao,
      quantidade: vals.quantidade,
      peso:       Number(vals.peso.toFixed(2))
    }));

    res.json({
      trafegos: trafegos.size,
      quantidade,
      peso:     Number(peso.toFixed(2)),
      poroes
    });
  } catch (error) {
    console.error('Erro ao calcular dashboard por período:', error);
    res.status(500).json({ error: 'Erro ao calcular dashboard por período' });
  }
});

// Rota: Dashboard por Período TESTE (totais + detalhamento por porão)
router.get('/dashboard-periodo-teste', async (req, res) => {
  const { data, viagem, periodo } = req.query;
  if (!data || !viagem || !periodo) {
    return res.status(400).json({ error: 'Parâmetros ausentes' });
  }

  const periodos = {
    P1: { inicio: '07:00:00', fim: '13:00:00' },
    P2: { inicio: '13:00:00', fim: '19:00:00' },
    P3: { inicio: '19:00:00', fim: '01:00:00' },
    P4: { inicio: '01:00:00', fim: '07:00:00' }
  };
  if (!periodos[periodo]) {
    return res.status(400).json({ error: 'Período inválido (use P1..P4)' });
  }

  const pad2 = (n) => String(n).padStart(2, '0');
  function addDaysLocal(yyyyMMdd, days) {
    const [Y, M, D] = yyyyMMdd.split('-').map(Number);
    const d = new Date(Y, M - 1, D);
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function minusOneSecond(ts) {
    try {
      const [d, hms] = ts.split(' ');
      const [Y, M, D] = d.split('-').map(Number);
      const [hh, mm, ss] = hms.split(':').map(Number);
      const dt = new Date(Y, M - 1, D, hh, mm, ss);
      dt.setSeconds(dt.getSeconds() - 1);
      return `${dt.getFullYear()}-${pad2(dt.getMonth()+1)}-${pad2(dt.getDate())} ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}:${pad2(dt.getSeconds())}`;
    } catch (e) {
      console.error('minusOneSecond falhou para', ts, e);
      return ts; // fallback
    }
  }

  const { inicio, fim } = periodos[periodo];
  let dataInicio, dataFim;
  if (periodo === 'P3') {
    dataInicio = `${data} ${inicio}`;
    dataFim    = `${addDaysLocal(data, 1)} ${fim}`;
  } else if (periodo === 'P4') {
    const next = addDaysLocal(data, 1);
    dataInicio = `${next} ${inicio}`;
    dataFim    = `${next} ${fim}`;
  } else {
    dataInicio = `${data} ${inicio}`;
    dataFim    = `${data} ${fim}`;
  }

  const viagemId = parseInt(viagem, 10);
  const waitTimeout = (ms, label) =>
    new Promise((_, rej) => setTimeout(() => rej(new Error(`Timeout ${label} (${ms}ms)`)), ms));

  // ===== agregador (com produto por porão) =====
  const toNum = (x) => {
    const v = parseFloat(x);
    return Number.isFinite(v) ? v : 0;
  };

  function agrega(linhas, campos = { qtd: 'In Period', peso: 'GrossWeight In Period' }) {
    try {
      const list = Array.isArray(linhas) ? linhas : [];
      const trafegos = new Set();
      let quantidade = 0;
      let peso = 0;
      const poroesMap = Object.create(null);

      for (const it of list) {
        if (it && it['Trafego Protocolo']) trafegos.add(it['Trafego Protocolo']);
        const q = toNum(it?.[campos.qtd]);
        const p = toNum(it?.[campos.peso]);

        const porao = it?.['Porão'] || it?.porao || '—';
        if (!poroesMap[porao]) poroesMap[porao] = { quantidade: 0, peso: 0, produtos: Object.create(null) };
        poroesMap[porao].quantidade += q;
        poroesMap[porao].peso += p;

        // nome da mercadoria: pode vir como "Commodity" (se quoted) ou "commodity" (pg downcase)
        const prod = it?.Commodity || it?.commodity || null;
        if (prod) {
          poroesMap[porao].produtos[prod] = (poroesMap[porao].produtos[prod] || 0) + p;
        }

        quantidade += q;
        peso += p;
      }

      const poroes = Object.entries(poroesMap).map(([porao, v]) => {
        let produto = '—';
        if (v.produtos && Object.keys(v.produtos).length) {
          produto = Object.entries(v.produtos).sort((a, b) => b[1] - a[1])[0][0];
        }
        return { porao, produto, quantidade: v.quantidade, peso: Number(v.peso.toFixed(2)) };
      });

      return {
        trafegos: trafegos.size,
        quantidade,
        peso: Number(peso.toFixed(2)),
        poroes,
      };
    } catch (e) {
      console.error('agrega() falhou:', e);
      return { trafegos: 0, quantidade: 0, peso: 0, poroes: [] };
    }
  }

  // ===== execução =====
  try {
    const filtrosAtual = {
      dataDe: dataInicio,
      dataAte: dataFim,
      viagem: viagemId,
      periodo
    };

    const DATA_MIN = '2000-01-01 00:00:00';
    const filtrosAnterior = {
      dataDe: DATA_MIN,
      dataAte: minusOneSecond(dataInicio),
      viagem: viagemId
    };

    console.time('buscar_atual');
    let dadosAtual = [];
    try {
      dadosAtual = await Promise.race([
        relatorioServicoEmbarque.buscar(filtrosAtual),
        waitTimeout(20000, 'buscar(atual)')
      ]);
    } catch (e) {
      console.error('Falha em buscar(atual):', e?.message || e);
      dadosAtual = [];
    } finally {
      console.timeEnd('buscar_atual');
    }

    console.time('buscar_anterior');
    let dadosAnterior = [];
    try {
      dadosAnterior = await Promise.race([
        relatorioServicoEmbarque.buscar(filtrosAnterior),
        waitTimeout(15000, 'buscar(anterior)')
      ]);
      if (!Array.isArray(dadosAnterior)) dadosAnterior = [];
    } catch (e) {
      console.warn('Anterior falhou/timeout:', e?.message || e);
      dadosAnterior = [];
    } finally {
      console.timeEnd('buscar_anterior');
    }

    console.log('dashboard-periodo-teste | janela:', { dataInicio, dataFim, periodo },
      '| atual:', Array.isArray(dadosAtual) ? dadosAtual.length : 0,
      '| anterior:', dadosAnterior.length);

    // debug rápido: ver colunas disponíveis
    if (dadosAtual?.[0]) console.log('amostra ATUAL keys:', Object.keys(dadosAtual[0]));
    if (dadosAnterior?.[0]) console.log('amostra ANTERIOR keys:', Object.keys(dadosAnterior[0]));

    const atual = agrega(dadosAtual, { qtd: 'In Period', peso: 'GrossWeight In Period' });

    const anteriorTemBefore =
      dadosAnterior.length > 0 &&
      (('Before Period' in (dadosAnterior[0] || {})) || ('GrossWeight Before Period' in (dadosAnterior[0] || {})));

    const anterior = agrega(dadosAnterior, {
      qtd: anteriorTemBefore ? 'Before Period' : 'In Period',
      peso: anteriorTemBefore ? 'GrossWeight Before Period' : 'GrossWeight In Period',
    });

    const todosPoroes = new Set([
      ...(atual.poroes || []).map(p => String(p.porao)),
      ...(anterior.poroes || []).map(p => String(p.porao)),
    ]);
    const idx = (arr) => Object.fromEntries((arr || []).map(x => [String(x.porao), x]));
    const mA = idx(atual.poroes);
    const mB = idx(anterior.poroes);

    const poroesAtual = [];
    const poroesAnterior = [];
    for (const porao of todosPoroes) {
      const a = mA[porao] || { porao, produto: '—', quantidade: 0, peso: 0 };
      const b = mB[porao] || { porao, produto: '—', quantidade: 0, peso: 0 };
      poroesAtual.push(a);
      poroesAnterior.push(b);
    }

    const resumo = {
      atual: { ...atual, poroes: poroesAtual },
      anterior: { ...anterior, poroes: poroesAnterior },
      variacao: {
        trafegos: (atual.trafegos || 0) - (anterior.trafegos || 0),
        quantidade: (atual.quantidade || 0) - (anterior.quantidade || 0),
        peso: Number(((atual.peso || 0) - (anterior.peso || 0)).toFixed(2)),
      },
      janela: { dataInicio, dataFim }
    };

    return res.json(resumo);
  } catch (error) {
    console.error('Erro ao calcular dashboard por período (bloco externo):', error);
    return res.status(500).json({ error: 'Erro ao calcular dashboard por período' });
  }
});


// Rota: Datas com ordens de serviço para uma viagem (para dropdown)

router.get('/viagem/:id/datas', async (req, res) => {
  const viagemId = parseInt(req.params.id, 10);
  if (!viagemId) return res.status(400).json({ error: 'viagem inválida' });

  try {
    const sql = `
      SELECT DISTINCT
        to_char((pos.updated_at AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM-DD') AS value,
        to_char((pos.updated_at AT TIME ZONE 'America/Sao_Paulo')::date, 'DD/MM/YYYY') AS label
      FROM processo_ordem_servico pos
      WHERE pos.viagem_id = $1
      ORDER BY value DESC;
    `;
    const { rows } = await pool.query(sql, [viagemId]); // ajuste seu pool/conn
    res.json({ viagem: viagemId, dias: rows }); // [{value:'2025-08-28', label:'28/08/2025'}, ...]
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Erro ao listar datas da viagem' });
  }
});



// Rota: Dashboard KPIs + gráfico (exemplo adicional)
router.get('/dashboard', async (req, res) => {
  try {
    const kpisQuery = `
      SELECT
        COUNT(DISTINCT processo_ordem_servico.id) AS total_embarques,
        SUM(processo_container_mercadoria.peso_bruto) AS peso_total,
        COUNT(DISTINCT navio.id) AS navios_ativos
      FROM processo_ordem_servico
      JOIN processo_ordem_servico_item ON processo_ordem_servico.id = processo_ordem_servico_item.servico
      JOIN processo_container_mercadoria ON processo_ordem_servico_item.carga = processo_container_mercadoria.id
      JOIN processo ON processo.id = processo_ordem_servico.processo
      JOIN navio_viagem ON navio_viagem.id = processo.viagem
      JOIN navio ON navio.id = navio_viagem.navio
    `;
    const kpisResult = await client.query(kpisQuery);

    const produtosQuery = `
      SELECT
        produto.descricao,
        SUM(processo_container_mercadoria.peso_bruto) AS peso
      FROM processo_container_mercadoria
      JOIN produto ON produto.id = processo_container_mercadoria.produto
      GROUP BY produto.descricao
      ORDER BY peso DESC
      LIMIT 5
    `;
    const produtosResult = await client.query(produtosQuery);

    res.json({
      kpis: kpisResult.rows[0],
      produtos: produtosResult.rows
    });
  } catch (err) {
    console.error('Erro no dashboard:', err);
    res.status(500).json({ error: 'Erro ao carregar dashboard' });
  }
});

module.exports = router;
