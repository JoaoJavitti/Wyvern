# 🐉 Wyvern Launcher
Um launcher modernizado para jogos de PC, projetado para uma experiência premium com foco em navegação por controle (gamepad).

## 🚀 Funcionalidades Principais
- **Layout de Três Colunas**: Design moderno estilo dashboard com barra lateral de filtros, área principal de jogos e barra de atividade recente.
- **Destaque Dinâmico (Hero Section)**: O último jogo jogado ganha destaque com visualização de data da última vez jogado em formato `dd/mm/yyyy`.
- **Fundo Adaptativo**: O launcher gera automaticamente um fundo desfocado e elegante usando a imagem da própria capa do jogo focado.
- **Suporte Total a Controles**: Navegação espacial completa compatível com controles de PlayStation, Xbox e genéricos.
- **Sistema de Favoritos**: Adicione jogos aos favoritos com um atalho rápido (`F` ou `Quadrado/X`).
- **Busca Online de Capas**: Integração com Bing Images para baixar capas de jogos automaticamente.
- **Teclado Virtual**: Interface de pesquisa otimizada para ser usada 100% com o controle.
- **Atividade Recente**: Acesso rápido aos seus 3 últimos jogos jogados na barra lateral direita.
- **Drag & Drop**: Adicione jogos instantaneamente arrastando o executável (`.exe`) ou atalho (`.lnk`) para a janela.

## 🎮 Controles
| Ação | Teclado | Gamepad (Xbox / PS) |
|------|---------|---------------------|
| Selecionar / Abrir | `Enter` | `A` / `Cross` |
| Voltar / Cancelar | `Esc` / `Backspace` | `B` / `Circle` |
| Favoritar Game | `F` | `X` / `Square` |
| Alterar Capa | `C` | `Select` / `Share` |
| Opções / Configs | `O` ou `S` | `Menu` / `Options` |
| Remover Jogo | `Delete` | `Y` / `Triangle` |
| Sair do App | - | Segurar `Home / PS Button` (1.5s) |

## 🛠️ Como Rodar (Desenvolvimento)
1. Certifique-se de ter o [Node.js](https://nodejs.org/) instalado.
2. Clone o repositório e instale as dependências:
   ```bash
   npm install
   ```
3. Inicie o Launcher:
   ```bash
   npm start
   ```

## 📦 Como Buildar (Produção)
Para gerar o instalador executável (`.exe`) para Windows com atalho na área de trabalho:
1. Instale o Electron Builder (caso não tenha):
   ```bash
   npm install electron-builder --save-dev
   ```
2. Execute o comando de build:
   ```bash
   npm run build
   ```
O instalador oficial será gerado dentro da pasta `dist/`. O instalador incluirá:
- **Atalho na Área de Trabalho** automático.
- **Atalho no Menu Iniciar**.
- **Desinstalador Completo** acessível pelo Painel de Controle ou pasta de instalação.

---
## 📝 Licença
Este projeto está sob a licença [MIT](LICENSE).

*Wyvern Launcher - Sua biblioteca, modernizada.*
