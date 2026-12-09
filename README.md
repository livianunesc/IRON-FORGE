# Iron Forge do Brasil

Site comercial de equipamentos de força com catálogo, orientação por tipo de projeto e configurador WebGL. Para acompanhar as prioridades da operação e do site, consulte o [relatório comercial](RELATORIO-COMERCIAL.md).

## Abrir sem instalar

Abra `index.html` em um navegador com JavaScript. O arquivo é autossuficiente: CSS, uma única tag `script type="module"`, Three.js, fontes, imagens e geometrias estão embutidos. Não depende de CDN, modelos externos, servidor ou build para abrir. Para publicar, basta enviar `index.html` a uma hospedagem estática.

## Personalização

Cinco modelos procedurais: anilha com quatro aberturas, dumbbell, halter, barra W e suporte. É possível girar com arraste ou setas, aproximar com rolagem/pinça/botões, restaurar com duplo clique ou zero, inspecionar em modo ampliado e alternar a iluminação. Escape fecha a ampliação. Acabamento, textura (fundido, jateado ou escovado), intensidade de relevo, peso nominal e gravação atualizam o modelo; barra e suporte usam suas referências fixas de comprimento/estrutura. As vistas Frente, 3/4 e Verso e a inspeção de textura facilitam a avaliação do material. Dumbbells e halteres usam cabeças circulares metálicas, ombros chanfrados e pegada recartilhada. “Adicionar ao orçamento” inclui uma cópia da configuração no resumo do formulário.

A seção **Sua logo** aceita PNG com transparência ou fundo uniforme e ajusta a silhueta ao quadrado de referência de 4 × 4 cm, sem distorcer o desenho. Na anilha, a logo e o peso ficam em relevo baixo no próprio metal. Nos dumbbells e halteres, a logo central e o peso em kg são recortados na placa metálica, que acompanha o acabamento da peça e é presa por parafusos nos dois lados. O suporte também aceita uma placa com logo recortada. A base plástica pode ser vermelha, laranja, amarela, verde, azul ou violeta. A logo preparada pode ser baixada em PNG com fundo transparente e compartilhada com o resumo do orçamento. O processamento acontece no navegador.

Os modelos são ilustrativos, sem precisão dimensional ou validação estrutural. Pesos, gravações e acabamentos dependem de análise técnica e confirmação da fábrica. A foto da seção sobre a marca é do Unsplash, conforme o material original. A ambientação da abertura e as imagens de barra e suporte foram geradas como referências visuais. As imagens dos produtos são ilustrativas. Sem WebGL, a configuração textual e o orçamento continuam disponíveis.

O formulário reúne produto ou projeto, contato, local de entrega, detalhes e a configuração 3D selecionada. O resumo é preparado no navegador para copiar e compartilhar. O recebimento digital de pedidos depende da definição de um canal comercial oficial.

## Editar os fontes

Requer Node.js 20.19+ ou 22.12+.

```sh
cd /workspace/IRON-FORGE
npm ci --cache /tmp/iron-forge-npm-cache --no-audit --no-fund
npm run build
npm run dev -- --port 5173
```

Edite `src/page.html`, `src/style.css`, `src/configurator.css`, `src/main.js`, `src/configurator.js` e `src/materials.js`. Execute `npm run build` para regenerar `index.html` e `dist/index.html`. A geração usa esbuild para incorporar a dependência Three.js; não altera o requisito de abertura sem instalação do HTML final. O servidor de desenvolvimento não é um endereço público.

As texturas são procedurais e locais, com mapas de cor, normal e rugosidade. O controle de relevo altera a iluminação aparente da superfície; não corresponde a uma especificação dimensional de fabricação.
