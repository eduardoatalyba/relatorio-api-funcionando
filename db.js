const { Client } = require('pg');

const client = new Client({

  user: 'postgres',
  host: '187.85.144.25',
  database: 'aduaneiro',
  password: 'Kh3Bhx08j5Q1',
  port: 5432,
});

client.connect()
  .then(() => console.log('🟢 Conectado ao PostgreSQL'))
  .catch(err => console.error('🔴 Erro ao conectar ao PostgreSQL:', err));

module.exports = client;
