const client = require('../db');
const pessoa = require('../utils/pessoa');

const relatorioServicoEmbarque = {
  async buscar(filtro) {
    const condicoes = [];
    if (filtro.dataDe) {
      condicoes.push(`processo_ordem_servico.updated_at >= TO_TIMESTAMP('${filtro.dataDe}', 'YYYY-MM-DD HH24:MI:SS')`);
    }
    if (filtro.dataAte) {
      condicoes.push(`processo_ordem_servico.updated_at <= TO_TIMESTAMP('${filtro.dataAte}', 'YYYY-MM-DD HH24:MI:SS')`);
    }
    if (filtro.viagem) {
      condicoes.push(`processo.viagem = ${filtro.viagem}`);
    }

    const where = condicoes.length > 0 ? 'AND ' + condicoes.join(' AND ') : '';

    const query = `
      WITH linha_unica_por_mercadoria AS (
        SELECT DISTINCT ON (processo_container_mercadoria.id)
          processo_ordem_servico.id AS ordem_servico_id,
          processo_container_mercadoria.id AS mercadoria_id
        FROM processo_ordem_servico
        JOIN processo_ordem_servico_item ON processo_ordem_servico.id = processo_ordem_servico_item.servico
        JOIN processo_container_mercadoria ON processo_container_mercadoria.id = processo_ordem_servico_item.carga
        WHERE processo_ordem_servico.porto_protocolo IS NOT NULL
        ORDER BY processo_container_mercadoria.id, processo_ordem_servico.porto_protocolo DESC
      )
      SELECT
        processo.cod AS "Cod. Processo",
        processo_container_mercadoria.id AS "Id Mercadoria",
        MAX(pj_cliente.razao_social) AS shipper,
        MAX(produto.descricao) AS Commodity,
        processo_container_mercadoria.quantidade AS "Qtd. Manif",
        processo_ordem_servico_item.quantidade AS "In Period",
        processo_container_mercadoria.quantidade - processo_container_mercadoria.disponivel AS "Loaded",
        processo_container_mercadoria.disponivel AS balance,
        processo_container_mercadoria.peso_bruto AS "Total GrossWeight",
        processo_container_mercadoria.peso_liquido AS "Total NetWeight",
        (processo_container_mercadoria.peso_bruto / NULLIF(processo_container_mercadoria.quantidade, 0)) * processo_ordem_servico_item.quantidade AS "GrossWeight In Period",
        '' AS "GrossWeight Loaded",
        '' AS "GrossWeight balance",
        MAX(veiculo.placa) AS placa,
        ${pessoa.selectNome('motorista')},
        ${pessoa.selectDocumento('motorista', 'cpf_motorista')},
        ${pessoa.selectNome('transportador')},
        MAX(to_char(entrada.created_at,'HH24:mi:ss DD/MM/YYYY')) AS "Entrada",
        MAX(to_char(saida.created_at,'HH24:mi:ss DD/MM/YYYY')) AS "Saida",
        MAX(to_char(processo_ordem_servico.para,'HH24:mi:ss DD/MM/YYYY')) AS "Agendamento",
        MAX(to_char(processo_ordem_servico.updated_at,'HH24:mi:ss DD/MM/YYYY')) AS "Execução",
        processo_ordem_servico.porto_protocolo AS "Embarque Protocolo",
        MAX(trafego.porto_protocolo) AS "Trafego Protocolo",
        MAX(entrada.peso) AS "Peso Entrada",
        MAX(saida.peso) AS "Peso Saida",
        MAX(processo_documento.numero) AS numero,
        MAX(processo_documento.json->>'chave') AS "Nota Chave",
        MAX(navio.nome) AS Navio,
        MAX(processo.status) AS "Status Processo",
        MAX(trafego.local_origem) AS "Local Origem",
        MAX(navio_porao.descricao) AS porao,
        MAX(tabela_virtual_item.detalhes) AS terno
      FROM processo_ordem_servico
      JOIN linha_unica_por_mercadoria ON linha_unica_por_mercadoria.ordem_servico_id = processo_ordem_servico.id
      JOIN processo ON processo_ordem_servico.processo = processo.id
      LEFT JOIN trafego ON processo_ordem_servico.trafego = trafego.id AND trafego.deleted_at IS NULL
      LEFT JOIN trafego_pesagem entrada ON trafego.id = entrada.trafego AND entrada.movimento = 1 AND entrada.deleted_at IS NULL
      LEFT JOIN trafego_pesagem saida ON trafego.id = saida.trafego AND saida.movimento = 2 AND saida.deleted_at IS NULL
      LEFT JOIN processo_documento ON processo_documento.processo = processo.id AND processo_documento.deleted_at IS NULL
      LEFT JOIN documento ON processo_documento.documento = documento.id AND documento.nome = 'Nota Fiscal'
      LEFT JOIN navio_viagem ON processo.viagem = navio_viagem.id
      LEFT JOIN navio ON navio_viagem.navio = navio.id
      LEFT JOIN navio_porao ON navio.id = navio_porao.navio AND processo_ordem_servico.porao = navio_porao.id
      LEFT JOIN tabela_virtual_item ON tabela_virtual_item.id = processo_ordem_servico.terno
      JOIN servico ON processo_ordem_servico.servico = servico.id
      JOIN processo_ordem_servico_item ON processo_ordem_servico.id = processo_ordem_servico_item.servico
      LEFT JOIN veiculo ON trafego.veiculo = veiculo.id
      JOIN processo_container_mercadoria ON processo_container_mercadoria.id = processo_ordem_servico_item.carga
      JOIN produto ON processo_container_mercadoria.produto = produto.id
      LEFT JOIN pessoa AS cliente ON processo.cliente = cliente.id
      LEFT JOIN pessoa_juridica AS pj_cliente ON pj_cliente.pessoa = cliente.id
      ${pessoa.joinPessoa('trafego', 'motorista')}
      ${pessoa.joinPessoa('trafego', 'transportador')}
      WHERE processo_ordem_servico.porto_protocolo IS NOT NULL
      ${where}
      GROUP BY processo.cod, processo_container_mercadoria.id, processo_ordem_servico.porto_protocolo, processo_ordem_servico_item.quantidade, processo_container_mercadoria.quantidade, processo_container_mercadoria.disponivel, processo_container_mercadoria.peso_bruto
    `;

    const result = await client.query(query);
    const rows = result.rows.map(row => {
      const pesoUnitario = row['Total GrossWeight'] / row['Qtd. Manif'];
      row['GrossWeight Loaded'] = row['Loaded'] * pesoUnitario;
      row['GrossWeight balance'] = row['Total GrossWeight'] - row['GrossWeight Loaded'];
      return row;
    });

    return rows;
  }
};

module.exports = relatorioServicoEmbarque;
