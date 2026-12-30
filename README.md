# Contabilidade Milhas Plus

Painel de resultado financeiro diário da Milhas Plus, por setor.

- `index.html`: o sistema inteiro (uma página, sem etapa de build).
- `firestore.rules`: regras de acesso do banco de dados (projeto Firebase `contabilidade-mp`). Ao mudar este arquivo, cole o conteúdo em Firebase → Firestore → Regras e publique.
- `netlify.toml`: publicação no Netlify.

## Acesso

Cada pessoa entra com e-mail e senha ("Primeiro acesso"), confirma o e-mail e escolhe o setor. O pedido fica aguardando até um administrador liberar em Ajustes → Pessoas e acessos.

- Administrador: vê e altera tudo, fecha o dia, cadastra pessoas e a ligação com o Registro de Vendas.
- Setor (Financeiro, Pós-vendas, Pontos Nossos, Fornecimento, Controle de Pontos Latam, Emissão, RH): vê e altera só o próprio setor. A separação é feita pelas regras do banco, não só pela tela.

## Emissões

Vêm do Registro de Vendas pela ponte em Apps Script (endereço e chave ficam em Ajustes). O lucro conta no dia da emissão; o caixa é explicado pelo dia em que o cliente pagou e o fornecedor recebeu, que a ponte informa quando o histórico está instalado (`instalarMilis`).

## Muse (agente de IA)

`/api/muse` é uma função do Netlify (`netlify/functions/muse.js`, sem dependências) por onde o Muse de cada pessoa consulta e lança.

- O administrador cria uma chave por pessoa em Ajustes. No banco fica só o SHA-256 da chave (coleção `muse`).
- A chave de um setor só enxerga e lança no próprio setor; nada é apagado por essa porta; dia fechado não aceita lançamento.
- As contas usam o mesmo código da tela (o trecho é copiado para a função na montagem).
- A função acessa o Firestore com uma conta de serviço guardada na variável de ambiente `FIREBASE_SA` do Netlify (o JSON inteiro da chave). Sem ela, a função responde que falta configurar.
- Manual da API: `GET /api/muse?acao=ajuda`.
