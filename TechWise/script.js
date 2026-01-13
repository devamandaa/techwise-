/* ===========================
   TechWise — Diário da Transformação Digital
   Funcionalidades:
   - Navegação entre views (Feed/Novo/Sobre)
   - CRUD localStorage: criar, listar, editar, excluir
   - Fixar (pin) no topo
   - Busca por texto + filtro por tag
   - Modal para leitura/edição
   - Acessibilidade (aria-*)
=========================== */

const STORAGE_KEY = "tw_posts_v1";

// Elements
const yearEl = document.getElementById("year");
const navButtons = [...document.querySelectorAll(".nav-link")];
const views = {
  feed: document.getElementById("view-feed"),
  new: document.getElementById("view-new"),
  about: document.getElementById("view-about"),
};
const postsGrid = document.getElementById("posts");
const emptyState = document.getElementById("emptyState");
const searchInput = document.getElementById("search");
const tagFilter = document.getElementById("tagFilter");

// Form
const form = document.getElementById("postForm");
const titleInput = document.getElementById("title");
const tagsInput = document.getElementById("tags");
const contentInput = document.getElementById("content");
const pinInput = document.getElementById("pin");
const formStatus = document.getElementById("formStatus");

// Modal
const postModal = document.getElementById("postModal");
const modalTitle = document.getElementById("modalTitle");
const modalMeta = document.getElementById("modalMeta");
const modalBody = document.getElementById("modalBody");
const closeModalBtn = document.getElementById("closeModal");
const editBtn = document.getElementById("editBtn");
const deleteBtn = document.getElementById("deleteBtn");

// State
let posts = loadPosts();
let activePostId = null;
let currentQuery = "";
let currentTag = "";

// Init
updateYear();
bindNav();
renderAll();
hydrateTagFilter();
bindSearch();
bindForm();
bindModal();

function updateYear(){
  if (yearEl) yearEl.textContent = new Date().getFullYear();
}

function loadPosts(){
  try{
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(data)) return data;
  }catch(e){}
  return [];
}

function savePosts(){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(posts));
}

/* ========= Navegação ========= */
function bindNav(){
  navButtons.forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const view = btn.dataset.view;
      switchView(view);
      navButtons.forEach(b=>{
        b.classList.toggle("active", b===btn);
        b.setAttribute("aria-current", b===btn ? "page" : "false");
      });
    });
  });
}

function switchView(view){
  Object.entries(views).forEach(([key, el])=>{
    el.classList.toggle("view--active", key===view);
  });
  // foco no primeiro campo ao abrir "Novo"
  if (view === "new"){
    setTimeout(()=> titleInput.focus(), 10);
  }
}

/* ========= Renderização ========= */
function renderAll(){
  const filtered = getFilteredPosts();
  postsGrid.setAttribute("aria-busy", "true");
  postsGrid.innerHTML = "";

  if (filtered.length === 0){
    emptyState.hidden = false;
    postsGrid.setAttribute("aria-busy", "false");
    return;
  }
  emptyState.hidden = true;

  // Ordenação: pin primeiro, depois data desc
  filtered
    .sort((a,b)=>{
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return new Date(b.createdAt) - new Date(a.createdAt);
    })
    .forEach(p => postsGrid.appendChild(renderCard(p)));

  postsGrid.setAttribute("aria-busy", "false");
}

function renderCard(post){
  const card = document.createElement("article");
  card.className = "card";
  card.setAttribute("data-id", post.id);

  // Tags badges
  const tagBadges = post.tags.map(t=>`<span class="badge">#${escapeHTML(t)}</span>`).join(" ");

  card.innerHTML = `
    ${post.pinned ? `<span class="badge badge--pin">📌 Fixado</span>` : ``}
    <h3 class="post-title">${escapeHTML(post.title)}</h3>
    <p class="post-excerpt">${escapeHTML(excerpt(post.content, 220))}</p>

    <div class="post-meta">
      <span>🗓️ ${formatDate(post.createdAt)}</span>
      ${post.tags.length ? `<span>•</span> <span>${tagBadges}</span>` : ``}
    </div>

    <div class="post-actions">
      <button class="btn" data-action="read">Ler</button>
      <button class="btn" data-action="pin">${post.pinned ? "Desafixar" : "Fixar"}</button>
      <button class="btn-danger" data-action="delete">Excluir</button>
    </div>
  `;

  // Eventos
  card.querySelector('[data-action="read"]').addEventListener("click", ()=> openModal(post.id));
  card.querySelector('[data-action="pin"]').addEventListener("click", ()=> togglePin(post.id));
  card.querySelector('[data-action="delete"]').addEventListener("click", ()=> deletePost(post.id));

  return card;
}

function getFilteredPosts(){
  const q = currentQuery.trim().toLowerCase();
  const t = currentTag.trim().toLowerCase();

  return posts.filter(p=>{
    const matchesText = !q ||
      p.title.toLowerCase().includes(q) ||
      p.content.toLowerCase().includes(q) ||
      p.tags.join(",").toLowerCase().includes(q);

    const matchesTag = !t || p.tags.some(tag => tag.toLowerCase() === t);

    return matchesText && matchesTag;
  });
}

/* ========= Busca / Filtro ========= */
function bindSearch(){
  searchInput.addEventListener("input", (e)=>{
    currentQuery = e.target.value || "";
    renderAll();
  });

  tagFilter.addEventListener("change", (e)=>{
    currentTag = e.target.value || "";
    renderAll();
  });
}

function hydrateTagFilter(){
  const tags = new Set();
  posts.forEach(p => p.tags.forEach(t => tags.add(t)));
  const current = tagFilter.value;

  tagFilter.innerHTML = `<option value="">Filtrar por tag</option>`;
  [...tags].sort((a,b)=>a.localeCompare(b)).forEach(t=>{
    const opt = document.createElement("option");
    opt.value = t;
    opt.textContent = t;
    tagFilter.appendChild(opt);
  });

  // Restaurar seleção
  if ([...tagFilter.options].some(o=>o.value===current)) tagFilter.value = current;
}

/* ========= Formulário ========= */
function bindForm(){
  form.addEventListener("submit", (e)=>{
    e.preventDefault();
    formStatus.textContent = "";

    const title = titleInput.value.trim();
    const content = contentInput.value.trim();
    const tags = (tagsInput.value || "")
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);
    const pinned = !!pinInput.checked;

    if (!title || !content){
      announce(formStatus, "Preencha título e conteúdo.", true);
      return;
    }

    const newPost = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      title,
      content,
      tags,
      pinned,
      createdAt: new Date().toISOString(),
      updatedAt: null
    };

    posts.unshift(newPost);
    savePosts();
    hydrateTagFilter();
    renderAll();
    form.reset();
    pinInput.checked = false;
    announce(formStatus, "Post publicado com sucesso!", false);
    switchView("feed");
  });
}

/* ========= Modal ========= */
function bindModal(){
  closeModalBtn.addEventListener("click", closeModal);
  postModal.addEventListener("close", ()=> { activePostId = null; });

  // Ações de editar/excluir dentro do modal
  editBtn.addEventListener("click", handleEditFromModal);
  deleteBtn.addEventListener("click", handleDeleteFromModal);

  // ESC fecha o modal
  document.addEventListener("keydown", (e)=>{
    if (e.key === "Escape" && postModal.open) postModal.close();
  });
}

function openModal(id){
  const post = posts.find(p => p.id === id);
  if (!post) return;

  activePostId = id;
  modalTitle.textContent = post.title;
  modalMeta.innerHTML = `
    <span class="badge ${post.pinned ? "badge--pin" : ""}">
      ${post.pinned ? "📌 Fixado" : "Post"}
    </span>
    <span>•</span>
    <span>🗓️ ${formatDate(post.createdAt)}</span>
    ${post.updatedAt ? `<span>•</span><span>✏️ editado ${formatDate(post.updatedAt)}</span>` : ""}
    ${post.tags.length ? `<span>•</span><span>${post.tags.map(t=>`<span class="badge">#${escapeHTML(t)}</span>`).join(" ")}</span>` : ""}
  `;

  // Conteúdo preservando quebras de linha
  modalBody.textContent = post.content;

  if (typeof postModal.showModal === "function"){
    postModal.showModal();
  } else {
    // fallback se o navegador não suportar <dialog>
    postModal.setAttribute("open", "");
  }
}

function closeModal(){ postModal.close(); }

function handleEditFromModal(){
  const post = posts.find(p => p.id === activePostId);
  if (!post) return;

  // Preenche formulário para edição
  switchView("new");
  titleInput.value = post.title;
  contentInput.value = post.content;
  tagsInput.value = post.tags.join(", ");
  pinInput.checked = !!post.pinned;

  // Ao re-submeter, atualiza ao invés de criar
  const onSubmitEdit = (e)=>{
    e.preventDefault();

    const title = titleInput.value.trim();
    const content = contentInput.value.trim();
    const tags = (tagsInput.value || "")
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);
    const pinned = !!pinInput.checked;

    if (!title || !content){
      announce(formStatus, "Preencha título e conteúdo.", true);
      return;
    }

    post.title = title;
    post.content = content;
    post.tags = tags;
    post.pinned = pinned;
    post.updatedAt = new Date().toISOString();

    savePosts();
    hydrateTagFilter();
    renderAll();
    announce(formStatus, "Post atualizado!", false);

    // Limpa e restaura o listener original
    form.reset();
    pinInput.checked = false;
    form.removeEventListener("submit", onSubmitEdit);
    bindForm(); // garante que o submit volte ao fluxo de 'novo post'

    switchView("feed");
  };

  // Troca temporariamente o handler do submit para "editar"
  form.removeEventListener("submit", defaultSubmitHandler); // segurança caso exista
  form.addEventListener("submit", onSubmitEdit, { once:true });

  // Fecha modal para edição no formulário
  closeModal();
}

// guarda o handler padrão para poder remover quando necessário
function defaultSubmitHandler(e){ /* substituído em bindForm() */ }

function handleDeleteFromModal(){
  if (!activePostId) return;
  deletePost(activePostId);
  closeModal();
}

/* ========= Ações ========= */
function togglePin(id){
  const i = posts.findIndex(p => p.id === id);
  if (i < 0) return;
  posts[i].pinned = !posts[i].pinned;
  posts[i].updatedAt = new Date().toISOString();
  savePosts();
  renderAll();
}

function deletePost(id){
  const before = posts.length;
  posts = posts.filter(p => p.id !== id);
  if (posts.length !== before){
    savePosts();
    hydrateTagFilter();
    renderAll();
  }
}

/* ========= Utilitários ========= */
function formatDate(iso){
  const d = new Date(iso);
  return d.toLocaleString("pt-BR", { dateStyle:"medium", timeStyle:"short" });
}

function excerpt(text, max=200){
  const t = (text || "").trim().replace(/\s+/g," ");
  return t.length > max ? t.slice(0, max-1) + "…" : t;
}

function escapeHTML(s){
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function announce(el, msg, isError=false){
  if (!el) return;
  el.textContent = msg;
  el.style.color = isError ? "var(--danger)" : "var(--success)";
}

/* ========= Qualidade de vida ========= */
// Permite Enter na busca sem submeter form algum
searchInput.addEventListener("keydown", (e)=>{
  if (e.key === "Enter") e.preventDefault();
});

// Clique fora do conteúdo fecha modal (quando suportado)
postModal?.addEventListener("click", (e)=>{
  const rect = postModal.querySelector(".modal-content")?.getBoundingClientRect();
  if (!rect) return;
  const inDialog = (
    e.clientX >= rect.left && e.clientX <= rect.right &&
    e.clientY >= rect.top && e.clientY <= rect.bottom
  );
  if (!inDialog) postModal.close();
});
