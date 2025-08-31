const pessoaUtils = {
  /**
   * Gera os JOINs para pessoa física e jurídica, dado um tipo (ex: motorista, transportador)
   * @param {string} aliasTabelaOrigem - ex: 'trafego'
   * @param {string} tipo - ex: 'motorista' ou 'transportador'
   * @returns {string} SQL para JOIN
   */
  joinPessoa: (aliasTabelaOrigem, tipo) => {
    return `
      LEFT JOIN pessoa AS ${tipo} ON ${aliasTabelaOrigem}.${tipo} = ${tipo}.id
      LEFT JOIN pessoa_juridica AS pj_${tipo} ON pj_${tipo}.pessoa = ${tipo}.id
      LEFT JOIN pessoa_fisica AS pf_${tipo} ON pf_${tipo}.pessoa = ${tipo}.id
    `;
  },

  /**
   * Retorna SELECT do nome com MAX() para evitar conflito com GROUP BY
   * @param {string} tipo
   * @returns {string} SQL para SELECT nome
   */
  selectNome: (tipo) => {
    return `MAX(COALESCE(pj_${tipo}.razao_social, pf_${tipo}.nome)) AS "${tipo}_nome"`;
  },

  /**
   * Retorna SELECT de CPF ou CNPJ com MAX() para evitar conflito com GROUP BY
   * @param {string} tipo
   * @param {string} alias
   * @returns {string} SQL para SELECT documento
   */
  selectDocumento: (tipo, alias) => {
    return `MAX(COALESCE(pf_${tipo}.cpf, pj_${tipo}.cnpj)) AS "${alias}"`;
  }
};

module.exports = pessoaUtils;
