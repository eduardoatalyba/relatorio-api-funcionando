const API_URL = 'http://localhost:3000/relatorio';

export async function buscarRelatorioEmbarque(params) {
  const url = new URL(`${API_URL}/embarque`);
  Object.entries(params).forEach(([key, value]) => {
    if (value) url.searchParams.append(key, value);
  });

  const response = await fetch(url);
  if (!response.ok) throw new Error('Erro ao buscar dados');
  return await response.json();
}
