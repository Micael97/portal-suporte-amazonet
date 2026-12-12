<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Portal Suporte Técnico — Amazonet</title>
  <link rel="icon" type="image/svg+xml" href="./favicon.svg?v=1" />
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    :root {
      --amz-bg-base: #02040a;
      --amz-glass-bar: rgba(6, 14, 30, 0.78);
      --amz-glass-card: rgba(7, 16, 34, 0.80);
      --amz-glass-deep: rgba(3, 9, 22, 0.82);
      --amz-glass-head: rgba(13, 30, 58, 0.78);
      --amz-border: rgba(56, 189, 248, 0.16);
      --amz-border-strong: rgba(56, 189, 248, 0.36);
    }

    html, body {
      background-color: var(--amz-bg-base);
    }

    .sched-table { width: 100%; border-collapse: collapse; }
    .sched-table th, .sched-table td { border: 1px solid var(--amz-border); text-align: center; padding: 6px 4px; font-size: 12px; }
    .cell-f { background: rgba(239, 68, 68, 0.2); color: #fca5a5; font-weight: 800; }
    .cell-he { background: rgba(245, 158, 11, 0.2); color: #fcd34d; font-weight: 800; }
    .cell-fe { background: rgba(59, 130, 246, 0.2); color: #93c5fd; font-weight: 800; }
    .cell-work { background: rgba(4, 11, 24, 0.72); color: #64748b; }
    .dimmed-row { opacity: 0.2; }
    .selected-day { box-shadow: inset 0 0 0 2px #f59e0b; }

    .mural-frame {
      background: radial-gradient(circle at 50% 0%, rgba(14, 165, 233, 0.20) 0%, rgba(7, 16, 34, 0.88) 55%, rgba(4, 9, 24, 0.94) 100%);
      border: 1px solid rgba(56, 189, 248, 0.22);
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(125, 211, 252, 0.18);
      padding: 16px;
      border-radius: 16px;
    }
    .parabens-letter {
      display: inline-block;
      font-weight: 800;
      color: #f8fafc;
      letter-spacing: 0.04em;
    }

    .login-bg {
      background-color: #02040a;
      position: relative;
      overflow: hidden;
    }
    .login-beam-1 {
      position: absolute;
      width: 140%;
      height: 180px;
      top: 18%;
      left: -20%;
      background: linear-gradient(90deg, transparent, rgba(29, 78, 216, 0.55), rgba(14, 165, 233, 0.45), transparent);
      transform: rotate(-32deg);
      filter: blur(42px);
      pointer-events: none;
    }
    .login-beam-2 {
      position: absolute;
      width: 140%;
      height: 220px;
      bottom: 12%;
      left: -15%;
      background: linear-gradient(90deg, transparent, rgba(30, 64, 175, 0.5), rgba(37, 99, 235, 0.4), transparent);
      transform: rotate(-32deg);
      filter: blur(55px);
      pointer-events: none;
    }
    .login-card {
      position: relative;
      background: radial-gradient(circle at 50% 0%, rgba(14, 165, 233, 0.42) 0%, rgba(15, 23, 42, 0.86) 38%, rgba(4, 9, 24, 0.94) 100%);
      border: 1px solid rgba(56, 189, 248, 0.22);
      box-shadow: 0 25px 60px rgba(0, 0, 0, 0.75), inset 0 1px 0 rgba(125, 211, 252, 0.35);
      backdrop-filter: blur(22px);
      -webkit-backdrop-filter: blur(22px);
      border-radius: 28px;
    }
    .login-pill {
      background: rgba(255, 255, 255, 0.07);
      border: 1px solid rgba(148, 163, 184, 0.25);
      transition: border-color 0.2s, background-color 0.2s;
    }
    .login-pill:focus-within {
      border-color: rgba(56, 189, 248, 0.75);
      background: rgba(255, 255, 255, 0.1);
    }
    .login-submit-circle {
      background: linear-gradient(135deg, #38bdf8 0%, #0284c7 100%);
      box-shadow: 0 0 22px rgba(56, 189, 248, 0.75);
    }
    .login-submit-circle:hover {
      box-shadow: 0 0 30px rgba(56, 189, 248, 0.95);
      transform: scale(1.04);
    }

    input:-webkit-autofill,
    input:-webkit-autofill:hover,
    input:-webkit-autofill:focus {
      -webkit-text-fill-color: #f8fafc !important;
      -webkit-box-shadow: 0 0 0 1000px #0c192d inset !important;
      caret-color: #f8fafc;
      border-radius: 6px;
      transition: background-color 5000s ease-in-out 0s;
    }

    #app-view.portal-bg {
      background-color: var(--amz-bg-base);
      background-image:
        radial-gradient(ellipse 68% 48% at 74% 6%, rgba(14, 165, 233, 0.30) 0%, rgba(12, 74, 110, 0.16) 38%, transparent 70%),
        radial-gradient(ellipse 64% 46% at 14% 94%, rgba(29, 78, 216, 0.32) 0%, rgba(30, 58, 138, 0.15) 40%, transparent 72%),
        linear-gradient(148deg, #02040a 0%, #040b1a 48%, #02050d 100%);
      background-attachment: fixed;
    }

    #app-view header,
    #app-view #sidebar {
      background-color: var(--amz-glass-bar);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      border-color: var(--amz-border);
    }

    #app-view header {
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.45);
    }

    #app-view .bg-slate-900,
    #app-view .bg-slate-900\/70,
    #app-view .bg-slate-900\/80,
    #app-view .bg-slate-900\/90 {
      background-color: var(--amz-glass-card);
      background-image: linear-gradient(180deg, rgba(56, 189, 248, 0.05) 0%, rgba(7, 16, 34, 0) 36%);
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.40), inset 0 1px 0 rgba(125, 211, 252, 0.10);
    }

    #app-view .bg-slate-950,
    #app-view .bg-slate-950\/80,
    #app-view .bg-slate-950\/70,
    #app-view .bg-slate-950\/60 {
      background-color: var(--amz-glass-deep);
    }

    #app-view .bg-slate-800,
    #app-view .bg-slate-800\/80 {
      background-color: var(--amz-glass-head);
    }

    #app-view .hover\:bg-slate-800:hover,
    #app-view .hover\:bg-slate-800\/40:hover {
      background-color: rgba(14, 165, 233, 0.14);
    }

    #app-view .hover\:bg-slate-700:hover {
      background-color: rgba(24, 52, 96, 0.90);
    }

    #app-view .hover\:bg-red-600:hover {
      background-color: #dc2626;
    }

    #app-view .border-slate-800,
    #app-view .border-slate-800\/80,
    #app-view .border-slate-800\/70 {
      border-color: var(--amz-border);
    }

    #app-view .border-slate-700 {
      border-color: rgba(125, 211, 252, 0.24);
    }

    #app-view .divide-slate-800\/80 > :not([hidden]) ~ :not([hidden]),
    #app-view .divide-slate-800\/70 > :not([hidden]) ~ :not([hidden]) {
      border-color: rgba(56, 189, 248, 0.10);
    }

    #app-view .bg-blue-600 {
      background-color: #0284c7;
      background-image: linear-gradient(135deg, #0ea5e9 0%, #0284c7 55%, #0369a1 100%);
      border: 1px solid rgba(125, 211, 252, 0.42);
      box-shadow: 0 0 16px rgba(14, 165, 233, 0.34);
    }

    #app-view .bg-blue-600:hover,
    #app-view .hover\:bg-blue-500:hover {
      background-image: linear-gradient(135deg, #38bdf8 0%, #0ea5e9 55%, #0284c7 100%);
      box-shadow: 0 0 22px rgba(56, 189, 248, 0.48);
    }

    #app-view input:focus,
    #app-view select:focus,
    #app-view textarea:focus {
      outline: none;
      border-color: var(--amz-border-strong);
      box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.18);
    }

    #app-view select option {
      background-color: #061226;
      color: #e2e8f0;
    }

    #app-view input[type="date"]::-webkit-calendar-picker-indicator {
      filter: invert(0.85) sepia(0.2) saturate(2) hue-rotate(175deg);
      cursor: pointer;
    }

    ::-webkit-scrollbar { width: 8px; height: 8px; }
    ::-webkit-scrollbar-track { background: #02040a; }
    ::-webkit-scrollbar-thumb { background: rgba(56, 189, 248, 0.26); border-radius: 999px; }
    ::-webkit-scrollbar-thumb:hover { background: rgba(56, 189, 248, 0.46); }

    @media (min-width: 768px) {
      #sidebar.sidebar-collapsed { width: 4rem; padding-left: 0.5rem; padding-right: 0.5rem; }
      #sidebar.sidebar-collapsed .nav-label, #sidebar.sidebar-collapsed .sidebar-title { display: none; }
      #sidebar.sidebar-collapsed .sidebar-top { justify-content: center; }
      #sidebar.sidebar-collapsed .nav-btn { justify-content: center; padding-left: 0; padding-right: 0; }
      #sidebar.sidebar-collapsed #collapse-icon { transform: rotate(180deg); }
    }
  </style>
</head>
<body class="bg-[#02040a] text-slate-100 min-h-screen font-sans">

  <!-- TELA DE LOGIN -->
  <div id="login-view" class="login-bg min-h-screen flex items-center justify-center p-4">
    <div class="login-beam-1"></div>
    <div class="login-beam-2"></div>

    <div class="login-card w-full max-w-sm p-8 z-10">
      <div class="text-center mb-8">
        <h1 class="text-2xl font-extrabold tracking-tight text-white">Bem-vindo de volta</h1>
        <p class="text-xs text-slate-400 mt-1.5">Acesse sua conta • Suporte Amazonet</p>
      </div>

      <form id="login-form" class="space-y-4">
        <div class="login-pill rounded-full px-5 py-2.5">
          <label for="email" class="block text-[10px] font-medium text-slate-400 leading-none mb-1">E-mail:</label>
          <input id="email" type="email" required placeholder="nome@amazonet.local"
            class="w-full bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none" />
        </div>

        <div class="login-pill rounded-full pl-5 pr-2 py-2 flex items-center gap-2">
          <div class="flex-1 min-w-0">
            <label for="password" class="block text-[10px] font-medium text-slate-400 leading-none mb-1">Senha:</label>
            <input id="password" type="password" required placeholder="••••••••••••"
              class="w-full bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none" />
          </div>
          <button id="login-btn" type="submit" title="Entrar"
            class="login-submit-circle w-11 h-11 rounded-full flex items-center justify-center text-slate-950 shrink-0 transition">
            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <line x1="5" y1="12" x2="19" y2="12"></line>
              <polyline points="12 5 19 12 12 19"></polyline>
            </svg>
          </button>
        </div>

        <div class="flex justify-end pr-2">
          <button id="forgot-btn" type="button" class="text-[11px] text-slate-400 hover:text-sky-300 transition">
            Esqueceu a senha?
          </button>
        </div>

        <p id="login-error" class="text-xs text-rose-400 text-center hidden"></p>
        <p id="login-info" class="text-xs text-emerald-400 text-center hidden"></p>
      </form>

      <div class="flex items-center gap-3 my-6">
        <div class="h-px flex-1 bg-slate-700/70"></div>
        <span class="text-[11px] text-slate-400 uppercase tracking-wider">Ou</span>
        <div class="h-px flex-1 bg-slate-700/70"></div>
      </div>

      <button id="google-login-btn" type="button"
        class="w-full py-2.5 px-4 rounded-full border border-slate-600/80 bg-slate-900/60 hover:bg-slate-800/80 hover:border-sky-400/60 flex items-center justify-center gap-2.5 text-xs font-semibold text-slate-100 transition">
        <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24">
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.73 2.9c2.18-2.01 3.69-4.97 3.69-8.72z"/>
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09L2.18 7.07C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.73-2.9c-.98.66-2.23 1.06-3.55 1.06-2.86 0-5.29-1.93-6.16-4.53L2.18 16.93C3.99 20.53 7.7 23 12 23z"/>
        </svg>
        <span>Entrar com Google</span>
      </button>
    </div>
  </div>

  <!-- PAINEL LOGADO -->
  <div id="app-view" class="portal-bg hidden min-h-screen flex flex-col">
    <header class="bg-slate-900 border-b border-slate-800 px-4 md:px-6 py-3 flex items-center justify-between sticky top-0 z-20">
      <div class="flex items-center gap-3">
        <button id="menu-toggle" class="md:hidden px-2 py-1 rounded bg-slate-800 text-slate-200 text-sm" title="Abrir menu">☰</button>
        <div class="flex items-center gap-2.5">
          <img src="./favicon.svg?v=1" alt="Ícone Suporte" class="w-7 h-7 rounded-lg shrink-0" />
          <span class="font-bold text-white tracking-tight">Suporte</span>
        </div>
        <span id="user-badge" class="text-xs px-2 py-0.5 rounded bg-slate-800 text-sky-300 uppercase font-semibold"></span>
      </div>
      <div class="flex items-center gap-4">
        <span id="user-name" class="text-sm text-slate-300 hidden sm:inline"></span>
        <button id="logout-btn" class="text-xs px-3 py-1.5 rounded bg-slate-800 hover:bg-red-600 transition">Sair</button>
      </div>
    </header>

    <div class="flex flex-1">
      <aside id="sidebar" class="hidden md:flex flex-col w-56 bg-slate-900 border-r border-slate-800 p-3 space-y-1 shrink-0 transition-all duration-200">
        <div class="sidebar-top flex items-center justify-between px-2 pb-2 mb-1 border-b border-slate-800/80">
          <p class="sidebar-title text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Navegação</p>
          <button id="sidebar-collapse-btn" type="button" title="Fechar barra lateral"
            class="hidden md:flex items-center justify-center w-8 h-8 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition">
            <svg id="collapse-icon" class="w-4 h-4 transition-transform duration-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2"></rect>
              <line x1="9" y1="3" x2="9" y2="21"></line>
              <polyline points="15 15 12 12 15 9"></polyline>
            </svg>
          </button>
        </div>

        <button data-tab="avisos" title="Avisos"
          class="nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium bg-blue-600 text-white transition">
          <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
            <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
          </svg>
          <span class="nav-label truncate">Avisos</span>
        </button>

        <button data-tab="escalas" title="Escalas"
          class="nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 transition">
          <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2"></rect>
            <line x1="16" y1="2" x2="16" y2="6"></line>
            <line x1="8" y1="2" x2="8" y2="6"></line>
            <line x1="3" y1="10" x2="21" y2="10"></line>
          </svg>
          <span class="nav-label truncate">Escalas</span>
        </button>

        <button data-tab="pops" title="POPs / Manuais"
          class="nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 transition">
          <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
            <polyline points="14 2 14 8 20 8"></polyline>
            <line x1="16" y1="13" x2="8" y2="13"></line>
            <line x1="16" y1="17" x2="8" y2="17"></line>
          </svg>
          <span class="nav-label truncate">POPs / Manuais</span>
        </button>

        <button data-tab="ferramentas" title="Ferramentas"
          class="nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 transition">
          <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>
          </svg>
          <span class="nav-label truncate">Ferramentas</span>
        </button>

        <button data-tab="native" title="NATIVE"
          class="nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 transition">
          <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>
          </svg>
          <span class="nav-label truncate">NATIVE</span>
        </button>

        <button data-tab="gameficacao" title="Gameficação"
          class="nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 transition">
          <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path>
            <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path>
            <path d="M4 22h16"></path>
            <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path>
            <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path>
            <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path>
          </svg>
          <span class="nav-label truncate">Gameficação</span>
        </button>

        <button data-tab="ipc" title="IPC"
          class="nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 transition">
          <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <circle cx="12" cy="12" r="6"></circle>
            <circle cx="12" cy="12" r="2"></circle>
          </svg>
          <span class="nav-label truncate">IPC</span>
        </button>

        <button data-tab="relatorio" title="Relatório"
          class="nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 transition">
          <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="20" x2="18" y2="10"></line>
            <line x1="12" y1="20" x2="12" y2="4"></line>
            <line x1="6" y1="20" x2="6" y2="14"></line>
            <line x1="2" y1="20" x2="22" y2="20"></line>
          </svg>
          <span class="nav-label truncate">Relatório</span>
        </button>

        <button id="nav-relatorio-lideranca" data-tab="relatorio-lideranca" title="Relatório Liderança"
          class="hidden nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 transition">
          <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20V10"></path>
            <path d="M18 20V4"></path>
            <path d="M6 20v-4"></path>
          </svg>
          <span class="nav-label truncate">Relatório Liderança</span>
        </button>

        <button id="nav-tickets-avaliados" data-tab="tickets-avaliados" title="Tickets Avaliados"
          class="hidden nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 transition">
          <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
          </svg>
          <span class="nav-label truncate">Tickets Avaliados</span>
        </button>

        <button data-tab="aniversario" title="Aniversário"
          class="nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 transition">
          <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"></path>
            <path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"></path>
            <path d="M2 21h20"></path>
            <path d="M7 8v3"></path>
            <path d="M12 8v3"></path>
            <path d="M17 8v3"></path>
            <path d="M7 4h.01"></path>
            <path d="M12 4h.01"></path>
            <path d="M17 4h.01"></path>
          </svg>
          <span class="nav-label truncate">Aniversário</span>
        </button>
      </aside>

      <main class="flex-1 p-4 md:p-6 max-w-full w-full mx-auto space-y-6 overflow-x-hidden">
        <div id="tab-avisos" class="tab-content"></div>

        <div id="tab-escalas" class="tab-content hidden space-y-4">
          <div class="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
            <button data-subtab="helpdesk" class="subtab-btn px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white">Escalas da Equipe</button>
            <button data-subtab="atividades" class="subtab-btn px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800">Atividades Teleoperadores</button>
            <button data-subtab="especiais" class="subtab-btn px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800">Escalas Especiais</button>
          </div>
          <div id="subtab-helpdesk"></div>
          <div id="subtab-atividades" class="hidden"></div>
          <div id="subtab-especiais" class="hidden"></div>
        </div>

        <div id="tab-pops" class="tab-content hidden"></div>
        <div id="tab-ferramentas" class="tab-content hidden"></div>
        <div id="tab-native" class="tab-content hidden"></div>
        <div id="tab-gameficacao" class="tab-content hidden"></div>
        <div id="tab-ipc" class="tab-content hidden"></div>
        <div id="tab-relatorio" class="tab-content hidden"></div>
        <div id="tab-relatorio-lideranca" class="tab-content hidden"></div>
        <div id="tab-tickets-avaliados" class="tab-content hidden"></div>
        <div id="tab-aniversario" class="tab-content hidden"></div>
      </main>
    </div>
  </div>

  <script type="module">
    import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
    import {
      getAuth,
      signInWithEmailAndPassword,
      signInWithPopup,
      GoogleAuthProvider,
      sendPasswordResetEmail,
      signOut,
      onAuthStateChanged
    } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
    import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

    const firebaseConfig = {
      apiKey: "AIzaSyC9yj3seIf9WPbBxfH15IYVcmbid8XIG74",
      authDomain: "portal-suporte-et.firebaseapp.com",
      projectId: "portal-suporte-et",
      storageBucket: "portal-suporte-et.firebasestorage.app",
      messagingSenderId: "21940981078",
      appId: "1:21940981078:web:92f7119117c4c45d2c1af7"
    };

    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const db = getFirestore(app);
    const googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });

    const ROLE_DEFAULT_LABELS = {
      admin: 'O Criador',
      supervisor: 'Supervisor',
      lideranca: 'Líder',
      operador: 'Operador'
    };

    const loginView = document.getElementById('login-view');
    const appView = document.getElementById('app-view');
    const loginError = document.getElementById('login-error');
    const loginInfo = document.getElementById('login-info');
    const loginBtn = document.getElementById('login-btn');
    const googleBtn = document.getElementById('google-login-btn');
    const logoutBtn = document.getElementById('logout-btn');
    const userBadgeEl = document.getElementById('user-badge');
    const sidebar = document.getElementById('sidebar');
    const collapseBtn = document.getElementById('sidebar-collapse-btn');

    const cleanups = [];
    let currentIsCreator = false;
    let currentIsLeader = false;
    let currentUserRole = '';
    let currentUserUid = '';
    let currentUserName = '';
    let currentUserEmail = '';
    let currentUserCargo = '';
    let currentUserSector = '';
    let anivIniciado = false;
    let ferrIniciado = false;
    let nativeIniciado = false;
    let popsIniciado = false;
    let gamefIniciado = false;
    let ipcIniciado = false;
    let relIniciado = false;
    let relLidIniciado = false;
    let ticketsAvalIniciado = false;

    const esc = (str) => String(str || '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));

    async function runCleanups() {
      const tasks = [];
      while (cleanups.length) {
        try {
          const res = cleanups.pop()();
          if (res && typeof res.then === 'function') tasks.push(res);
        } catch (_) {}
      }
      if (tasks.length) {
        await Promise.race([
          Promise.allSettled(tasks),
          new Promise(resolve => setTimeout(resolve, 1500))
        ]);
      }
    }

    function showLoginError(msg) {
      loginInfo.classList.add('hidden');
      loginError.textContent = msg;
      loginError.classList.remove('hidden');
    }

    function showLoginInfo(msg) {
      loginError.classList.add('hidden');
      loginInfo.textContent = msg;
      loginInfo.classList.remove('hidden');
    }

    function applySidebarState(collapsed) {
      sidebar.classList.toggle('sidebar-collapsed', collapsed);
      collapseBtn.title = collapsed ? 'Abrir barra lateral' : 'Fechar barra lateral';
      try { localStorage.setItem('portal_sidebar_collapsed', collapsed ? '1' : '0'); } catch (_) {}
    }

    try { if (localStorage.getItem('portal_sidebar_collapsed') === '1') applySidebarState(true); } catch (_) {}
    collapseBtn.addEventListener('click', () => applySidebarState(!sidebar.classList.contains('sidebar-collapsed')));

    function renderModuleError(container, fileName, err) {
      if (!container) return;
      container.innerHTML = `
        <div class="bg-rose-950/50 border border-rose-800 rounded-xl p-4 text-xs text-rose-300">
          <strong>Erro ao carregar ${esc(fileName)}:</strong> ${esc(err.message)}<br>
          Verifique se o arquivo <code>${esc(fileName)}</code> está na raiz do repositório com o nome exato em minúsculas.
        </div>`;
    }

    async function loadModule(fileName, container, initFnName, stopFnName, params) {
      try {
        const mod = await import(`./${fileName}?v=${Date.now()}`);
        if (stopFnName && typeof mod[stopFnName] === 'function') cleanups.push(mod[stopFnName]);
        mod[initFnName](params);
      } catch (err) {
        console.error(`Falha em ${fileName}:`, err);
        renderModuleError(container, fileName, err);
      }
    }

    function switchTab(tabName) {
      if ((tabName === 'relatorio-lideranca' || tabName === 'tickets-avaliados') && !currentIsLeader) return;

      document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
      const targetEl = document.getElementById(`tab-${tabName}`);
      if (targetEl) targetEl.classList.remove('hidden');

      document.querySelectorAll('.nav-btn').forEach(btn => {
        const active = btn.dataset.tab === tabName;
        btn.classList.toggle('bg-blue-600', active);
        btn.classList.toggle('text-white', active);
        btn.classList.toggle('text-slate-300', !active);
        btn.classList.toggle('hover:bg-slate-800', !active);
      });
      if (window.innerWidth < 768) sidebar.classList.add('hidden');

      if (tabName === 'aniversario' && !anivIniciado) {
        anivIniciado = true;
        const container = document.getElementById('tab-aniversario');
        loadModule('aniversarios.js', container, 'initAniversarios', null, container);
      }

      if (tabName === 'pops' && !popsIniciado) {
        popsIniciado = true;
        const container = document.getElementById('tab-pops');
        loadModule('pops.js', container, 'initPops', 'stopPops', { container });
      }

      if (tabName === 'ferramentas' && !ferrIniciado) {
        ferrIniciado = true;
        const container = document.getElementById('tab-ferramentas');
        loadModule('ferramentas.js', container, 'initFerramentas', null, container);
      }

      if (tabName === 'native' && !nativeIniciado) {
        nativeIniciado = true;
        const container = document.getElementById('tab-native');
        loadModule('native.js', container, 'initNative', null, container);
      }

      if (tabName === 'gameficacao' && !gamefIniciado) {
        gamefIniciado = true;
        const container = document.getElementById('tab-gameficacao');
        loadModule('gameficacao.js', container, 'initGameficacao', null, {
          db,
          container,
          isLeader: currentIsLeader,
          isCreator: currentIsCreator,
          userSector: currentUserSector
        });
      }

      if (tabName === 'ipc' && !ipcIniciado) {
        ipcIniciado = true;
        const container = document.getElementById('tab-ipc');
        loadModule('ipc.js', container, 'initIpc', null, {
          container,
          isLeader: currentIsLeader,
          isCreator: currentIsCreator,
          userName: currentUserName,
          userEmail: currentUserEmail,
          userSector: currentUserSector
        });
      }

      if (tabName === 'relatorio' && !relIniciado) {
        relIniciado = true;
        const container = document.getElementById('tab-relatorio');
        loadModule('relatorio.js', container, 'initRelatorio', null, container);
      }

      if (tabName === 'relatorio-lideranca' && !relLidIniciado && currentIsLeader) {
        relLidIniciado = true;
        const container = document.getElementById('tab-relatorio-lideranca');
        loadModule('relatorio-lideranca.js', container, 'initRelatorioLideranca', null, container);
      }

      if (tabName === 'tickets-avaliados' && !ticketsAvalIniciado && currentIsLeader) {
        ticketsAvalIniciado = true;
        const container = document.getElementById('tab-tickets-avaliados');
        loadModule('tickets-avaliados.js', container, 'initTicketsAvaliados', null, { container });
      }
    }

    document.querySelectorAll('.nav-btn').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
    document.getElementById('menu-toggle').addEventListener('click', () => {
      sidebar.classList.toggle('hidden');
      sidebar.classList.toggle('flex');
    });

    document.querySelectorAll('.subtab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.subtab;
        ['helpdesk', 'atividades', 'especiais'].forEach(key => {
          document.getElementById(`subtab-${key}`)?.classList.toggle('hidden', target !== key);
        });
        document.querySelectorAll('.subtab-btn').forEach(b => {
          const act = b.dataset.subtab === target;
          b.className = act
            ? 'subtab-btn px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white'
            : 'subtab-btn px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800';
        });
      });
    });

    onAuthStateChanged(auth, async (user) => {
      await runCleanups();

      if (!user) {
        currentIsCreator = false;
        currentIsLeader = false;
        currentUserRole = '';
        currentUserUid = '';
        currentUserName = '';
        currentUserEmail = '';
        currentUserCargo = '';
        currentUserSector = '';
        anivIniciado = false;
        ferrIniciado = false;
        nativeIniciado = false;
        popsIniciado = false;
        gamefIniciado = false;
        ipcIniciado = false;
        relIniciado = false;
        relLidIniciado = false;
        ticketsAvalIniciado = false;
        document.getElementById('nav-relatorio-lideranca')?.classList.add('hidden');
        document.getElementById('nav-tickets-avaliados')?.classList.add('hidden');
        [
          'tab-avisos', 'subtab-helpdesk', 'subtab-atividades', 'subtab-especiais', 'tab-pops',
          'tab-ferramentas', 'tab-native', 'tab-gameficacao', 'tab-ipc',
          'tab-relatorio', 'tab-relatorio-lideranca', 'tab-tickets-avaliados', 'tab-aniversario'
        ].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.innerHTML = '';
        });
        switchTab('avisos');
        loginView.classList.remove('hidden');
        appView.classList.add('hidden');
        return;
      }

      let role = 'operador';
      let nome = user.displayName || user.email;
      let cargo = '';
      let sector = '';
      const isGoogleLogin = user.providerData?.some(p => p.providerId === 'google.com');

      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (snap.exists()) {
          const data = snap.data() || {};
          if (data.active === false) {
            await signOut(auth);
            showLoginError('Seu acesso está desativado. Procure a liderança.');
            return;
          }
          role = String(data.role || 'operador').trim().toLowerCase();
          nome = String(data.name || nome).trim();
          cargo = String(data.cargo || '').trim();
          sector = String(data.sector || '').trim().toLowerCase();
        } else if (isGoogleLogin) {
          await signOut(auth);
          showLoginError('Conta Google não autorizada. Solicite à liderança o cadastro do seu acesso.');
          return;
        }
      } catch (err) {
        console.error(err);
        if (isGoogleLogin) {
          await signOut(auth);
          showLoginError('Não foi possível validar sua permissão de acesso.');
          return;
        }
      }

      const isCreator = role === 'admin';
      const isLeader = role === 'admin' || role === 'supervisor' || role === 'lideranca';
      const badgeLabel = cargo || ROLE_DEFAULT_LABELS[role] || role;

      currentIsCreator = isCreator;
      currentIsLeader = isLeader;
      currentUserRole = role;
      currentUserUid = user.uid;
      currentUserName = nome;
      currentUserEmail = user.email || '';
      currentUserCargo = badgeLabel;
      currentUserSector = sector;

      loginView.classList.add('hidden');
      appView.classList.remove('hidden');

      document.getElementById('user-name').textContent = nome;
      userBadgeEl.textContent = badgeLabel;
      userBadgeEl.className = isCreator
        ? 'text-xs px-2.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 uppercase font-bold tracking-wide'
        : 'text-xs px-2 py-0.5 rounded bg-slate-800 text-sky-300 uppercase font-semibold';

      document.getElementById('nav-relatorio-lideranca')?.classList.toggle('hidden', !isLeader);
      document.getElementById('nav-tickets-avaliados')?.classList.toggle('hidden', !isLeader);

      loadModule('avisos.js', document.getElementById('tab-avisos'), 'initAvisos', 'stopAvisos', {
        db, container: document.getElementById('tab-avisos'), isLeader, isCreator
      });
      loadModule('escala-helpdesk.js', document.getElementById('subtab-helpdesk'), 'initEscalaHelpdesk', 'stopEscalaHelpdesk', {
        db,
        container: document.getElementById('subtab-helpdesk'),
        isLeader,
        isCreator,
        userRole: currentUserRole,
        userSector: currentUserSector,
        userUid: currentUserUid,
        userName: currentUserName,
        userEmail: currentUserEmail,
        userCargo: currentUserCargo
      });
      loadModule('atividades.js', document.getElementById('subtab-atividades'), 'initAtividades', 'stopAtividades', {
        db, container: document.getElementById('subtab-atividades'), isLeader, isCreator
      });
      loadModule('escalas-especiais.js', document.getElementById('subtab-especiais'), 'initEscalasEspeciais', 'stopEscalasEspeciais', {
        db,
        container: document.getElementById('subtab-especiais'),
        isLeader,
        isCreator,
        userRole: currentUserRole,
        userSector: currentUserSector,
        userName: currentUserName,
        userEmail: currentUserEmail
      });
    });

    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      loginError.classList.add('hidden');
      loginInfo.classList.add('hidden');
      loginBtn.disabled = true;
      try {
        await signInWithEmailAndPassword(auth, document.getElementById('email').value.trim(), document.getElementById('password').value);
      } catch (err) {
        showLoginError('E-mail ou senha inválidos.');
      } finally {
        loginBtn.disabled = false;
      }
    });

    document.getElementById('forgot-btn').addEventListener('click', async () => {
      const email = document.getElementById('email').value.trim();
      if (!email) {
        showLoginError('Digite seu e-mail acima antes de solicitar a recuperação de senha.');
        return;
      }
      try {
        await sendPasswordResetEmail(auth, email);
        showLoginInfo('Link de recuperação enviado para o seu e-mail.');
      } catch (err) {
        showLoginError('Não foi possível enviar a recuperação para este e-mail.');
      }
    });

    googleBtn.addEventListener('click', async () => {
      loginError.classList.add('hidden');
      loginInfo.classList.add('hidden');
      googleBtn.disabled = true;
      try {
        await signInWithPopup(auth, googleProvider);
      } catch (err) {
        if (err.code !== 'auth/popup-closed-by-user') {
          showLoginError(`Falha no login com Google (${err.code || 'erro'}).`);
        }
      } finally {
        googleBtn.disabled = false;
      }
    });

    logoutBtn.addEventListener('click', async () => {
      logoutBtn.disabled = true;
      try {
        await runCleanups();
        await signOut(auth);
      } finally {
        logoutBtn.disabled = false;
      }
    });
  </script>
</body>
</html>
