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
