# Relatório comercial do site Iron Forge do Brasil

## Diagnóstico

O site tem uma identidade industrial reconhecível, cinco famílias de equipamentos e um configurador 3D que ajuda o comprador a visualizar acabamentos. O maior gargalo comercial da versão original está no fim da jornada. O painel gera um texto para copiar sem indicar um canal oficial onde o comprador possa entregá-lo. Antes de investir em tráfego, a prioridade é transformar a consulta em um orçamento rastreável e dar ao comprador informações suficientes para decidir o que cotar.

A análise cobre a página inicial, o catálogo, a apresentação da marca, os diferenciais, o simulador, o formulário, o rodapé e os arquivos de publicação. Os 25 arquivos do ZIP coincidem byte a byte com o commit `146e93f` usado como base.

| Área | O que foi observado na versão original | Impacto comercial |
| --- | --- | --- |
| Página inicial e navegação | A identidade é consistente, mas a primeira chamada enfatiza o treino e deixa a oferta de equipamentos e o pedido de orçamento em segundo plano. | O visitante precisa interpretar a oferta antes de saber onde agir. |
| Catálogo | Há filtros e cinco famílias, mas os cartões usam descrições genéricas. Faltam variantes, unidade de venda, compatibilidade e imagens reais de cada linha. | Compras por lote e reposições exigem contato mesmo para dúvidas básicas. |
| Marca e confiança | Essência, construção robusta, precisão e venda direta aparecem como mensagens de marca. O rodapé traz poucas informações sobre a empresa, o atendimento e a pós-venda. O README identifica fotos de ambientação e ilustrações de produto. | O comprador tem pouca evidência para comparar fornecedores ou justificar a escolha para sua equipe. |
| Simulador | O comprador pode personalizar cinco modelos e anexar uma configuração à cotação. A visualização é ilustrativa e os parâmetros exibidos dependem de confirmação técnica. | A ferramenta ajuda a explicar o projeto. O atendimento precisa confirmar a versão produzível, as medidas e o valor. |
| Orçamento | Nome, e-mail e interesse compõem um texto local. Não havia recebimento, protocolo, política de privacidade publicada ou canal oficial verificado. | A origem e o volume de oportunidades ficam desconhecidos. O cliente precisa concluir a entrega por conta própria. |
| Encontrabilidade e desempenho | Já existiam título, descrição, idioma, imagens com texto alternativo, foco visível e suporte a movimento reduzido. A versão autossuficiente reunia 3,4 MB em um HTML, com oito fontes TTF, imagens incorporadas e Three.js. As duas imagens de anilha eram idênticas. | O download inicial pode atrasar a primeira interação em redes móveis. Uma página única limita a descoberta de famílias específicas por busca. |

## Antes de colocar tráfego pago

| Prioridade | Entrega | Critério para aprovar |
| --- | --- | --- |
| P0 | Definir responsável pelo atendimento, canal oficial e rotina de leitura dos pedidos. Configurar o recebimento em produção e testar o fluxo completo. | Uma solicitação de teste chega ao atendimento, gera um protocolo e é localizada pelo responsável, que consegue registrar retorno e desfecho. |
| P0 | Publicar apenas informações confirmadas. Validar nome empresarial, contato, área atendida, prazos, frete, condições comerciais, garantia, manutenção e assistência. | A pessoa responsável pela operação consegue cumprir o que está publicado. Imagens de referência ficam identificadas onde o comprador decide. |
| P0 | Validar o uso de dados de contato e projeto. Definir responsáveis, finalidade, retenção, acesso, canal para solicitação do titular e descarte. | A política pública descreve o fluxo em produção e a equipe consegue atender uma solicitação de acesso ou exclusão. |
| P1 | Fotografar equipamentos reais em fundo neutro, incluindo escala e detalhes de encaixe. Publicar fichas por modelo e família. | Um comprador consegue conferir unidade de venda, variações, dimensões, capacidade e compatibilidade aplicáveis antes de pedir orçamento. |
| P1 | Criar páginas de entrada para academia, estúdio, compra em volume e treino em casa conforme o atendimento oferecido. | Cada página tem exemplos confirmados, uma seleção relevante de produtos e uma chamada de cotação apropriada. |
| P1 | Publicar sinais de confiança verificáveis. Priorizar identidade oficial, fotos de fabricação, projetos entregues, depoimentos autorizados e orientação de pós-venda. | Cada foto, depoimento ou alegação tem origem conhecida e autorização para uso. |
| P2 | Adicionar páginas por família, metadados de compartilhamento, URL canônica e sitemap após definir o domínio. | Páginas retornam HTTP 200, têm títulos próprios e ficam disponíveis para indexação. Só use dados estruturados com atributos comerciais confirmados. |

### Catálogo que ajuda a fechar a venda

- **Anilhas.** Mostrar massas disponíveis, diâmetro do furo, dimensões externas, espessura, acabamento e venda por peça, par ou kit.
- **Dumbbells e halteres.** Explicar a diferença entre as linhas, faixas de peso, tipo de pegada e formatos de venda. Mostrar detalhe da pegada e da fixação.
- **Barras em W.** Confirmar comprimento, diâmetro de encaixe, largura útil, presilhas incluídas e carga suportada com base na especificação validada.
- **Suportes.** Informar espaço ocupado, capacidade, compatibilidade, montagem e condições de instalação.
- **Preços e entrega.** Para itens padronizados, publicar preço, estoque e prazo quando houver dados confiáveis e uma rotina para mantê-los. Para projetos, pedir quantidade, cidade e UF, necessidades de personalização e prazo desejado. Mostrar quais condições precisam ser confirmadas antes da proposta.

## Operação comercial e qualidade do site

1. Organizar as solicitações por protocolo, origem, segmento, família e etapa comercial. Usar etapas simples como recebida, em contato, proposta enviada, ganha e perdida. Medir o tempo de primeira resposta e os motivos de perda.
2. Manter os dados em armazenamento persistente com acesso restrito e cópia de segurança testada. Se houver integração com CRM ou WhatsApp oficial, documentar quem recebe os pedidos e evitar o envio de dados de contato a ferramentas de métricas.
3. Verificar a jornada em telas estreitas e com teclado. Conferir a leitura dos campos, mensagens de erro e confirmação, foco de navegação, contraste, textos alternativos e saída do modo ampliado. Incluir um cenário com WebGL indisponível.
4. Medir o site publicado em celular antes de otimizar. Avaliar imagens WebP ou AVIF, fontes WOFF2, cache, compressão e carregamento do 3D próximo da seção em que é usado. Como referência, acompanhar LCP até 2,5 s, INP até 200 ms e CLS até 0,1 no 75º percentil. [Core Web Vitals](https://web.dev/articles/vitals)
5. Acompanhar visitas ao catálogo, cliques em orçamento, formulários iniciados, pedidos recebidos e propostas enviadas. Usar pedidos recebidos por visita e vendas por proposta para comparar períodos. Obter uma linha de base antes de estabelecer metas e segmentar por origem sem registrar nome, e-mail ou texto da configuração nas métricas.

## Escopo da atualização

A atualização trabalha a página comercial em HTML, CSS e JavaScript e acrescenta recepção de orçamentos em Python com SQLite quando habilitada. A cópia local permite que o visitante aproveite o resumo em hospedagem estática ou quando o recebimento estiver indisponível. O novo catálogo explica o que informar por família, com chamadas de orçamento e perguntas frequentes. Imagens WebP entram no lugar das imagens incorporadas, e a página carrega o JavaScript do 3D quando a seção se aproxima da tela. A lógica WebGL e a integração de seleção do simulador foram preservadas. Antes de anunciar o site como canal de vendas, resta configurar o recebimento em produção, validar o atendimento e confirmar os dados comerciais acima.
