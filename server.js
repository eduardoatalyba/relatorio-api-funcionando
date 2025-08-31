const express = require('express');
const cors = require('cors');
const relatorioRouter = require('./routes/relatorio');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

app.use('/relatorio', relatorioRouter);

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
