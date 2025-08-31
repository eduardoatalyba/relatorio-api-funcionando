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

// Rota: Dashboard por Período TESTE (totais + detalhamento por porão + clientes)
router.get('/dashboard-periodo-teste', async (req, res) => {
  const { data, viagem, periodo } = req.query;
  if (!data || !viagem || !periodo) {
    return res.status(400).json({ error: 'Parâmetros ausentes' });
  }

  // Definição dos períodos
  const periodos = {
    P1: { inicio: '07:00:00', fim: '13:00:00' },
    P2: { inicio: '13:00:00', fim: '19:00:00' },
    P3: { inicio: '19:00:00', fim: '01:00:00' }, // cruza meia-noite
    P4: { inicio: '01:00:00', fim: '07:00:00' }  // madrugada do dia seguinte
  };
  if (!periodos[periodo]) {
    return res.status(400).json({ error: 'Período inválido (use P1..P4)' });
  }

  // Helpers (sem timezone/UTC)
  const pad2 = (n) => String(n).padStart(2, '0');
  function addDaysLocal(yyyyMMdd, days) {
    const [Y, M, D] = yyyyMMdd.split('-').map(Number);
    const d = new Date(Y, M - 1, D);
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function minusOneSecond(ts) {
    // ts: "YYYY-MM-DD HH:mm:ss"
    const [d, hms] = ts.split(' ');
    const [Y, M, D] = d.split('-').map(Number);
    const [hh, mm, ss] = hms.split(':').map(Number);
    const dt = new Date(Y, M - 1, D, hh, mm, ss);
    dt.setSeconds(dt.getSeconds() - 1);
    return `${dt.getFullYear()}-${pad2(dt.getMonth()+1)}-${pad2(dt.getDate())} ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}:${pad2(dt.getSeconds())}`;
  }
  const toNum = (x) => {
    const v = parseFloat(x);
    return Number.isFinite(v) ? v : 0;
  };

  // Monta janela do período atual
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

  // Timeout simples
  const waitTimeout = (ms, label) =>
    new Promise((_, rej) => setTimeout(() => rej(new Error(`Timeout ${label} (${ms}ms)`)), ms));

  // Agregador com produto por porão (para aquele conjunto analisado)
  function agrega(linhas, campos = { qtd: 'In Period', peso: 'GrossWeight In Period' }) {
    try {
      const list = Array.isArray(linhas) ? linhas : [];
      const trafegos = new Set();
      let quantidade = 0;
      let peso = 0;

      const poroesMap = Object.create(null); // {porao: {quantidade, peso, produtos:{nome: peso}}}

      for (const it of list) {
        if (it && it['Trafego Protocolo']) trafegos.add(it['Trafego Protocolo']);

        const q = toNum(it?.[campos.qtd]);
        const p = toNum(it?.[campos.peso]);

        const porao = it?.['Porão'] || it?.porao || '—';
        const produto = it?.Commodity ?? it?.commodity ?? null;

        if (!poroesMap[porao]) poroesMap[porao] = { quantidade: 0, peso: 0, produtos: Object.create(null) };
        poroesMap[porao].quantidade += q;
        poroesMap[porao].peso += p;

        if (produto) {
          poroesMap[porao].produtos[produto] = (poroesMap[porao].produtos[produto] || 0) + p;
        }

        quantidade += q;
        peso += p;
      }

      const poroes = Object.entries(poroesMap).map(([porao, v]) => {
        let prodTop = '—';
        if (v.produtos && Object.keys(v.produtos).length) {
          prodTop = Object.entries(v.produtos).sort((a, b) => b[1] - a[1])[0][0];
        }
        return {
          porao,
          produto: prodTop,                // ← já retorna o produto “mais representativo” do conjunto
          quantidade: v.quantidade,
          peso: Number(v.peso.toFixed(2)),
        };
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

  // Consolida produtos por porão usando ATUAL + ANTERIOR (para termos um “padrão” mesmo quando zerado no atual)
  function produtosPorPoraoHistorico(dAtual, dAnterior, anteriorTemBefore) {
    const map = Object.create(null); // { porao: {produto: peso} }
    const add = (it, pesoField) => {
      const porao = it?.['Porão'] || it?.porao || '—';
      const prod  = it?.Commodity ?? it?.commodity ?? '—';
      const w     = toNum(it?.[pesoField]);
      if (!map[porao]) map[porao] = Object.create(null);
      map[porao][prod] = (map[porao][prod] || 0) + w;
    };

    dAtual.forEach(it => add(it, 'GrossWeight In Period'));
    const pesoAnteriorField = (anteriorTemBefore ? 'GrossWeight Before Period' : 'GrossWeight In Period');
    dAnterior.forEach(it => add(it, pesoAnteriorField));

    const padrao = Object.create(null); // { porao: 'PROD' }
    for (const porao of Object.keys(map)) {
      const arr = Object.entries(map[porao]).sort((a,b)=> b[1]-a[1]);
      padrao[porao] = arr.length ? arr[0][0] : '—';
    }
    return padrao;
  }

  // Agrupa por CLIENTE (shipper)
  function agregaClientes(dAtual, dAnterior, anteriorTemBefore) {
    const m = Object.create(null); // { cliente: {produtos:{}, ultimo:0, atual:0} }

    const add = (it, pesoField, bucket) => {
      const cli = it?.shipper || '—';
      const prod = it?.Commodity ?? it?.commodity ?? '—';
      const w = toNum(it?.[pesoField]);

      if (!m[cli]) m[cli] = { produtos: Object.create(null), ultimo: 0, atual: 0 };
      m[cli].produtos[prod] = (m[cli].produtos[prod] || 0) + w;
      if (bucket === 'now') m[cli].atual += w;
      else m[cli].ultimo += w;
    };

    dAtual.forEach(it => add(it, 'GrossWeight In Period', 'now'));
    const pesoAnteriorField = (anteriorTemBefore ? 'GrossWeight Before Period' : 'GrossWeight In Period');
    dAnterior.forEach(it => add(it, pesoAnteriorField, 'prev'));

    const out = Object.keys(m).map(cli => {
      const topProd = Object.entries(m[cli].produtos).sort((a,b)=> b[1]-a[1])[0]?.[0] || '—';
      const ultimo  = Number(m[cli].ultimo.toFixed(2));
      const atual   = Number(m[cli].atual.toFixed(2));
      const acum    = Number((ultimo + atual).toFixed(2));
      return {
        cliente: cli,           // CLIENTE
        produto: topProd,       // PRODUTO (pode editar no front se quiser)
        plano: 0,               // PLANO (0 por padrão -> usuário digita no front)
        ultimoPeriodo: ultimo,  // ÚLTIMO PERÍODO
        periodoAtual: atual,    // PERÍODO ATUAL
        acumulado: acum,        // ACUMULADO
        saldo: 0                // SALDO (calcule no front: plano - acumulado)
      };
    }).sort((a,b)=> a.cliente.localeCompare(b.cliente,'pt-BR',{sensitivity:'base'}));

    return out;
  }

  try {
    // Filtros
    const filtrosAtual = {
      dataDe: dataInicio,
      dataAte: dataFim,
      viagem: viagemId,
      periodo // remova se seu serviço não usa
    };

    // Anteriores da MESMA viagem até 1s antes de iniciar o período
    const DATA_MIN = '2000-01-01 00:00:00'; // ou início real da viagem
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
      console.error('Falha em buscar(atual):', e.message);
      dadosAtual = [];
    } finally {
      console.timeEnd('buscar_atual');
    }

    console.time('buscar_anterior');
    let dadosAnterior = [];
    try {
      dadosAnterior = await Promise.race([
        relatorioServicoEmbarque.buscar(filtrosAnterior),
        waitTimeout(20000, 'buscar(anterior)')
      ]);
      if (!Array.isArray(dadosAnterior)) dadosAnterior = [];
    } catch (e) {
      console.warn('Anterior falhou/timeout:', e.message);
      dadosAnterior = [];
    } finally {
      console.timeEnd('buscar_anterior');
    }

    console.log(
      'dashboard-periodo-teste | janela:',
      { dataInicio, dataFim, periodo },
      '| atual:', Array.isArray(dadosAtual) ? dadosAtual.length : 0,
      '| anterior:', dadosAnterior.length
    );

    // Agregações principais
    const atual = agrega(dadosAtual, {
      qtd: 'In Period',
      peso: 'GrossWeight In Period',
    });

    const anteriorTemBefore =
      dadosAnterior.length > 0 &&
      (('Before Period' in dadosAnterior[0]) || ('GrossWeight Before Period' in dadosAnterior[0]));

    const anterior = agrega(dadosAnterior, {
      qtd: anteriorTemBefore ? 'Before Period' : 'In Period',
      peso: anteriorTemBefore ? 'GrossWeight Before Period' : 'GrossWeight In Period',
    });

    // Conjunto completo de porões
    const setPoroes = new Set([
      ...atual.poroes.map(p => String(p.porao)),
      ...anterior.poroes.map(p => String(p.porao)),
    ]);

    // Produto “padrão” por porão a partir de TODO o histórico (anterior+atual)
    const produtoPadraoPorPorao = produtosPorPoraoHistorico(dadosAtual, dadosAnterior, anteriorTemBefore);

    // Indexadores
    const idx = (arr) => Object.fromEntries(arr.map(x => [String(x.porao), x]));
    const mA = idx(atual.poroes);
    const mB = idx(anterior.poroes);

    // Listas finais com TODOS os porões (mesmo zerados) e com um produto default
    const poroesAtual = [];
    const poroesAnterior = [];

    // ordena porão numericamente quando possível
    const poroesOrdenados = Array.from(setPoroes).sort((a,b)=>{
      const na = parseInt(a,10), nb = parseInt(b,10);
      if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
      return String(a).localeCompare(String(b), 'pt-BR');
    });

    for (const porao of poroesOrdenados) {
      const padrao = produtoPadraoPorPorao[porao] || mA[porao]?.produto || mB[porao]?.produto || '—';

      const a = mA[porao] || { porao, produto: padrao, quantidade: 0, peso: 0 };
      const b = mB[porao] || { porao, produto: padrao, quantidade: 0, peso: 0 };

      // se existir mas sem produto, injeta o padrão
      if (!a.produto) a.produto = padrao;
      if (!b.produto) b.produto = padrao;

      poroesAtual.push({
        porao,
        produto: a.produto,
        quantidade: a.quantidade,
        peso: Number(a.peso.toFixed(2))
      });

      poroesAnterior.push({
        porao,
        produto: b.produto,
        quantidade: b.quantidade,
        peso: Number(b.peso.toFixed(2))
      });
    }

    // Tabela de CLIENTES (shipper)
    const clientes = agregaClientes(dadosAtual, dadosAnterior, anteriorTemBefore);

    // Resumo/retorno
    const resumo = {
      atual:    { ...atual,    poroes: poroesAtual    },
      anterior: { ...anterior, poroes: poroesAnterior },
      variacao: {
        trafegos:   atual.trafegos - anterior.trafegos,
        quantidade: atual.quantidade - anterior.quantidade,
        peso:       Number((atual.peso - anterior.peso).toFixed(2)),
      },
      // produto default por porão (útil para pré-popular selects/inputs editáveis)
      defaults: {
        produtoPorPorao: produtoPadraoPorPorao
      },
      // tabela para renderizar: CLIENTE | PRODUTO | PLANO | ÚLTIMO PERÍODO | PERÍODO ATUAL | ACUMULADO | SALDO
      clientes,
      janela: { dataInicio, dataFim }
    };

    return res.json(resumo);
  } catch (error) {
    console.error('Erro ao calcular dashboard por período:', error);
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
