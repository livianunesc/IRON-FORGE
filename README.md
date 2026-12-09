# Iron Forge do Brasil

Site comercial de equipamentos de força com catálogo, simulador WebGL 3D e formulário de orçamento. A interface usa HTML, CSS e JavaScript. O recebimento de solicitações usa Python e SQLite.

[Relatório comercial](RELATORIO-COMERCIAL.md)

## Iniciar em um comando

Instale Node.js 20.19+ ou 22.12+ (com npm) e Python 3.11+. No terminal, entre na pasta do projeto e rode:

```sh
npm start
```

Abra [http://127.0.0.1:5000](http://127.0.0.1:5000). A primeira execução instala as dependências. O comando também gera a build e abre o servidor Python. Use Ctrl+C para encerrar. Se a porta estiver ocupada, rode `npm start -- --port 5001` e abra a porta indicada no terminal.

O formulário prepara um resumo local por padrão. O recebimento de orçamentos pode ser ativado conforme as instruções abaixo.

## Desenvolvimento e hospedagem estática

Para editar com recarregamento automático, rode `npm ci --cache .npm-cache` e depois `npm run dev`. O Vite serve o site na raiz com o modo de resumo local.

Para hospedagem estática, execute `npm run build` e publique o conteúdo de `dist/`. Os caminhos funcionam também em subdiretórios. Nesse modo, os dados ficam na página e o visitante pode copiar o resumo.

### Ativar o recebimento de orçamentos

```sh
IRON_FORGE_QUOTES_DB=./var/orcamentos.sqlite3 npm start
```

Quando configurado, o formulário valida e registra o pedido no SQLite e exibe um protocolo. A variável aponta para um arquivo privado, fora de `dist/`. O servidor cria arquivos novos com permissão `0600`. O diretório `var/` é ignorado pelo Git.

A API expõe `GET /api/status` para indicar disponibilidade e `POST /api/orcamentos` para registrar uma solicitação. O registro não dispara e-mail e não existe uma rota pública para consultar o banco.

Para revisar os pedidos na máquina autorizada, abra o banco em modo somente leitura:

```sh
python3 - <<'PYTHON'
from contextlib import closing
from pathlib import Path
import sqlite3

database = Path("var/orcamentos.sqlite3").resolve().as_uri() + "?mode=ro"
with closing(sqlite3.connect(database, uri=True)) as connection:
    for row in connection.execute(
        "SELECT id, created_at, interest, city FROM quotes ORDER BY created_at DESC LIMIT 20"
    ):
        print(*row, sep=" | ")
PYTHON
```

Os campos de contato e de projeto ficam na mesma tabela. A equipe deve acessar o banco em local privado, usando o protocolo para localizar o pedido.

## Publicação comercial

A aplicação WSGI é `server:application`. Em produção, use um servidor WSGI de produção atrás de HTTPS, limite de tráfego no proxy e um volume persistente e privado para o banco. O servidor embutido é para desenvolvimento e validação local. Configure o acesso da equipe aos pedidos, a retenção e os backups antes de ativar a coleta de solicitações reais.

Confirme o canal oficial, os dados da empresa e as condições de venda. A nota em `privacy.html` descreve o comportamento atual da aplicação e deve ser complementada com os dados e processos da empresa antes da publicação comercial. Consulte o relatório para critérios de aceite e prioridades.

## Simulador

A lógica WebGL permanece em `src/configurator.js` e `src/materials.js`. A seção inclui cinco modelos procedurais, opções de acabamento, textura, relevo, peso nominal quando aplicável e gravação. Ao clicar em “Adicionar ao orçamento”, a configuração selecionada compõe a solicitação. As peças e imagens são ilustrativas. Pesos, dimensões, gravações e acabamentos dependem de análise técnica e confirmação comercial. As fotos de ambientação vieram do Unsplash, conforme o README original.

## Verificação

```sh
npm run build
python3 -m unittest discover -s tests -v
```
