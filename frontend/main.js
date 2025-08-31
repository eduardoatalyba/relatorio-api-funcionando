new Vue({
  el: '#app',
  data: {
    dataDe: '',
    dataAte: '',
    viagem: '',
    relatorio: [],
    navios: [],        // <- ESSENCIAL
    loading: false,
    erro: ''
  },
  created() {
    this.buscarNavios();
  },
  methods: {
    async buscarNavios() {
      try {
        const res = await fetch('http://localhost:3000/relatorio/navios');
        this.navios = await res.json();
      } catch (err) {
        console.error('Erro ao carregar navios:', err);
      }
    },
    async buscar() {
      this.loading = true;
      this.erro = '';
      try {
        const url = new URL('http://localhost:3000/relatorio/embarque');
        if (this.dataDe) url.searchParams.append('dataDe', this.dataDe);
        if (this.dataAte) url.searchParams.append('dataAte', this.dataAte);
        if (this.viagem) url.searchParams.append('viagem', this.viagem);
        const res = await fetch(url);
        if (!res.ok) throw new Error('Erro ao buscar');
        const data = await res.json();
        this.relatorio = data;
      } catch (err) {
        this.erro = 'Erro ao buscar relatório';
        console.error(err);
      }
      this.loading = false;
    }
  }
});
