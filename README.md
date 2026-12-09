# Iron Forge do Brasil

Landing page com visual industrial, conteúdo original preservado e configurador WebGL 3D. A identidade usa preto `#050505`, grafite `#242424`, ferro `#555555`, branco `#F3F1EC` e laranja brasa `#F25A16` apenas como acento. O símbolo foi reconstruído a partir da referência: substituir pelo vetor oficial quando disponível.

## Abrir sem instalar

Abra `index.html` em um navegador com JavaScript. O arquivo é autossuficiente: CSS, uma única tag `script type="module"`, Three.js, fontes, imagens e geometrias estão embutidos. Não depende de CDN, modelos externos, servidor ou build para abrir. Para publicar, basta enviar `index.html` a uma hospedagem estática.

## Personalização

Cinco modelos procedurais: anilha com quatro aberturas, dumbbell, halter, barra W e suporte. É possível girar com arraste ou setas, aproximar com rolagem/pinça/botões, restaurar com duplo clique ou zero, inspecionar em modo ampliado e alternar a iluminação. Escape fecha a ampliação. Acabamento, textura (fundido, jateado ou escovado), intensidade de relevo, peso nominal e gravação atualizam o modelo; barra e suporte usam suas referências fixas de comprimento/estrutura. As vistas Frente, 3/4 e Verso e a inspeção de textura facilitam a avaliação do material. Dumbbells e halteres usam cabeças circulares metálicas, ombros chanfrados e pegada recartilhada. O padrão específico solicitado ainda depende de foto dos dumbbells/halteres; a referência recebida mostra uma anilha. “Adicionar ao orçamento” inclui uma cópia da configuração no resumo do formulário.

Os modelos são ilustrativos, sem precisão dimensional ou validação estrutural. Pesos, gravações e acabamentos dependem de análise técnica e confirmação da fábrica. As fotografias são do Unsplash e os produtos do catálogo são ilustrações. Sem WebGL, a configuração textual e o orçamento continuam disponíveis.

O formulário prepara um resumo para copiar; não envia dados. A integração com atendimento depende do contato comercial oficial.

## Editar os fontes

Requer Node.js 20.19+ ou 22.12+.

```sh
cd /workspace/IRON-FORGE
npm ci --cache /tmp/iron-forge-npm-cache --no-audit --no-fund
npm run build
npm run dev -- --port 5173
```

Edite `src/page.html`, `src/style.css`, `src/main.js`, `src/configurator.js` e `src/materials.js`. Execute `npm run build` para regenerar `index.html` e `dist/index.html`. A geração usa esbuild para incorporar a dependência Three.js; não altera o requisito de abertura sem instalação do HTML final. O servidor de desenvolvimento não é um endereço público.

As texturas são procedurais e locais, com mapas de cor, normal e rugosidade. O controle de relevo altera a iluminação aparente da superfície; não corresponde a uma especificação dimensional de fabricação. Os visuais do catálogo usam os mesmos modelos circulares do configurador.
