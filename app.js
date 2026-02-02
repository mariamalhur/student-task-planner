/**
 * Student Task Planner
 * - Add tasks
 * - Mark complete
 * - Delete
 * - Search, filter, sort
 * - Persist to localStorage
 */

const els = {
  form: document.getElementById("taskForm"),
  title: document.getElementById("taskTitle"),
  priority: document.getElementById("taskPriority"),
  due: document.getElementById("taskDue"),
  course: document.getElementById("taskCourse"),
  tags: document.getElementById("taskTags"),
  error: document.getElementById("formError"),
  resetBtn: document.getElementById("resetBtn"),

  search: document.getElementById("searchInput"),
  statusFilter: document.getElementById("statusFilter"),
  priorityFilter: document.getElementById("priorityFilter"),
  sortBy: document.getElementById("sortBy"),
  clearCompleted: document.getElementById("clearCompletedBtn"),
  clearAll: document.getElementById("clearAllBtn"),

  list: document.getElementById("taskList"),
  empty: document.getElementById("emptyState"),
  totalCount: document.getElementById("totalCount"),
  activeCount: document.getElementById("activeCount"),
  completedCount: document.getElementById("completedCount"),
};

const STORAGE_KEY = "student_task_planner_v1";

/** @type {Array<Task>} */
let tasks = loadTasks();

/**
 * @typedef {Object} Task
 * @property {string} id
 * @property {string} title
 * @property {"low"|"medium"|"high"} priority
 * @property {string|null} dueISO
 * @property {string|null} course
 * @property {string[]} tags
 * @property {boolean} completed
 * @property {number} createdAt
 */

// ---------- Utilities ----------
function uid() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function normalizeText(s) {
  return (s || "").toLowerCase().trim();
}

function parseTags(s) {
  return normalizeText(s)
    .split(",")
    .map(t => t.trim())
    .filter(Boolean)
    .slice(0, 8);
}

function formatDue(dueISO) {
  if (!dueISO) return "No due date";
  // dueISO is "YYYY-MM-DD"
  return `Due: ${dueISO}`;
}

function priorityRank(p) {
  // higher number = higher priority
  if (p === "high") return 3;
  if (p === "medium") return 2;
  return 1;
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function loadTasks() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// ---------- Validation ----------
function validateForm() {
  els.error.textContent = "";

  const title = els.title.value.trim();
  if (title.length < 3) {
    els.error.textContent = "Task title must be at least 3 characters.";
    return false;
  }
  if (title.length > 60) {
    els.error.textContent = "Task title must be 60 characters or less.";
    return false;
  }

  const course = els.course.value.trim();
  if (course && course.length > 12) {
    els.error.textContent = "Course code must be 12 characters or less.";
    return false;
  }

  return true;
}

// ---------- Create task ----------
function buildTaskFromForm() {
  return {
    id: uid(),
    title: els.title.value.trim(),
    priority: els.priority.value,
    dueISO: els.due.value ? els.due.value : null,
    course: els.course.value.trim() ? els.course.value.trim() : null,
    tags: parseTags(els.tags.value),
    completed: false,
    createdAt: Date.now(),
  };
}

// ---------- Rendering pipeline ----------
function getViewOptions() {
  return {
    q: normalizeText(els.search.value),
    status: els.statusFilter.value,
    priority: els.priorityFilter.value,
    sortBy: els.sortBy.value,
  };
}

function applyFilters(data, opts) {
  let out = [...data];

  // Search by title/course/tags
  if (opts.q) {
    out = out.filter(t => {
      const hay = [
        normalizeText(t.title),
        normalizeText(t.course || ""),
        (t.tags || []).join(" "),
      ].join(" ");
      return hay.includes(opts.q);
    });
  }

  // Status
  if (opts.status === "active") out = out.filter(t => !t.completed);
  if (opts.status === "completed") out = out.filter(t => t.completed);

  // Priority
  if (opts.priority !== "all") out = out.filter(t => t.priority === opts.priority);

  return out;
}

function applySort(data, sortBy) {
  const out = [...data];

  const byCreatedAsc = (a, b) => a.createdAt - b.createdAt;
  const byCreatedDesc = (a, b) => b.createdAt - a.createdAt;

  const byDueAsc = (a, b) => {
    // null due dates go last
    if (!a.dueISO && !b.dueISO) return 0;
    if (!a.dueISO) return 1;
    if (!b.dueISO) return -1;
    return a.dueISO.localeCompare(b.dueISO);
  };

  const byDueDesc = (a, b) => {
    if (!a.dueISO && !b.dueISO) return 0;
    if (!a.dueISO) return 1;
    if (!b.dueISO) return -1;
    return b.dueISO.localeCompare(a.dueISO);
  };

  const byPriorityDesc = (a, b) => priorityRank(b.priority) - priorityRank(a.priority);
  const byPriorityAsc = (a, b) => priorityRank(a.priority) - priorityRank(b.priority);

  switch (sortBy) {
    case "created_asc": out.sort(byCreatedAsc); break;
    case "due_asc": out.sort(byDueAsc); break;
    case "due_desc": out.sort(byDueDesc); break;
    case "priority_desc": out.sort(byPriorityDesc); break;
    case "priority_asc": out.sort(byPriorityAsc); break;
    default: out.sort(byCreatedDesc);
  }

  return out;
}

function render() {
  const opts = getViewOptions();
  const filtered = applyFilters(tasks, opts);
  const sorted = applySort(filtered, opts.sortBy);

  // Summary counts
  const total = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  const active = total - completed;

  els.totalCount.textContent = String(total);
  els.activeCount.textContent = String(active);
  els.completedCount.textContent = String(completed);

  // Empty state
  els.empty.style.display = (sorted.length === 0) ? "block" : "none";

  // Render list
  els.list.innerHTML = "";
  for (const task of sorted) {
    els.list.appendChild(renderTaskItem(task));
  }
}

function renderTaskItem(task) {
  const li = document.createElement("li");
  li.className = "task-item" + (task.completed ? " completed" : "");
  li.dataset.id = task.id;

  // Left: checkbox
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = task.completed;
  checkbox.ariaLabel = "Mark task complete";

  checkbox.addEventListener("change", () => {
    toggleComplete(task.id, checkbox.checked);
  });

  // Middle: main content
  const main = document.createElement("div");
  main.className = "task-main";

  const title = document.createElement("div");
  title.className = "task-title";
  title.textContent = task.title;

  const meta = document.createElement("div");
  meta.className = "task-meta";

  const courseText = task.course ? `Course: ${task.course}` : "No course";
  meta.textContent = `${courseText} â€¢ ${formatDue(task.dueISO)}`;

  const badges = document.createElement("div");
  badges.className = "badges";
  
  const priorityBadge = document.createElement("span");
  priorityBadge.className = `badge priority-${task.priority}`;
  priorityBadge.textContent = `Priority: ${task.priority.toUpperCase()}`;
  badges.appendChild(priorityBadge);
  // ----- Overdue badge -----
  if (task.dueISO && !task.completed) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const dueDate = new Date(task.dueISO);
    dueDate.setHours(0, 0, 0, 0);

    if (dueDate < today) {
      const overdueBadge = document.createElement("span");
      overdueBadge.className = "badge";
      overdueBadge.style.borderColor = "rgba(220,38,38,0.35)";
      overdueBadge.style.color = "#dc2626";
      overdueBadge.textContent = "Overdue";
      badges.appendChild(overdueBadge);
    }
  }


  if (task.tags.length > 0) {
    for (const tag of task.tags) {
      const tagEl = document.createElement("span");
      tagEl.className = "badge";
      tagEl.textContent = `#${tag}`;
      badges.appendChild(tagEl);
    }
  }

  main.appendChild(title);
  main.appendChild(meta);
  main.appendChild(badges);

  // Right: actions
  const actions = document.createElement("div");
  actions.className = "task-actions";

  const editBtn = document.createElement("button");
  editBtn.className = "icon-btn";
  editBtn.type = "button";
  editBtn.textContent = "Edit";

  editBtn.addEventListener("click", () => {
    startEdit(task.id);
  });

  const delBtn = document.createElement("button");
  delBtn.className = "icon-btn";
  delBtn.type = "button";
  delBtn.textContent = "Delete";

  delBtn.addEventListener("click", () => {
    deleteTask(task.id);
  });

  actions.appendChild(editBtn);
  actions.appendChild(delBtn);

  // Assemble
  li.appendChild(checkbox);
  li.appendChild(main);
  li.appendChild(actions);

  return li;
  
}

// ---------- CRUD operations ----------
function addTask(newTask) {
  tasks.unshift(newTask); // newest first
  saveTasks();
  render();
}

function toggleComplete(id, completed) {
  const t = tasks.find(x => x.id === id);
  if (!t) return;
  t.completed = completed;
  saveTasks();
  render();
}

function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  saveTasks();
  render();
}

function clearCompleted() {
  tasks = tasks.filter(t => !t.completed);
  saveTasks();
  render();
}

function clearAll() {
  tasks = [];
  saveTasks();
  render();
}

// ---------- Edit mode ----------
function startEdit(id) {
  const t = tasks.find(x => x.id === id);
  if (!t) return;

  // Pre-fill form
  els.title.value = t.title;
  els.priority.value = t.priority;
  els.due.value = t.dueISO || "";
  els.course.value = t.course || "";
  els.tags.value = (t.tags || []).join(", ");

  // Change submit behavior temporarily
  els.form.dataset.editId = id;
  els.form.querySelector("button[type='submit']").textContent = "Save Changes";
  els.error.textContent = "Editing mode: update fields then click â€œSave Changesâ€.";
}

function endEditMode() {
  delete els.form.dataset.editId;
  els.form.querySelector("button[type='submit']").textContent = "Add Task";
  els.error.textContent = "";
}

function saveEdit(id) {
  const t = tasks.find(x => x.id === id);
  if (!t) return;

  t.title = els.title.value.trim();
  t.priority = els.priority.value;
  t.dueISO = els.due.value ? els.due.value : null;
  t.course = els.course.value.trim() ? els.course.value.trim() : null;
  t.tags = parseTags(els.tags.value);

  saveTasks();
  endEditMode();
  els.form.reset();
  render();
}

// ---------- Event wiring ----------
els.form.addEventListener("submit", (e) => {
  e.preventDefault();

  if (!validateForm()) return;

  const editId = els.form.dataset.editId;
  if (editId) {
    saveEdit(editId);
    return;
  }

  addTask(buildTaskFromForm());
  els.form.reset();
  els.error.textContent = "";
});

els.resetBtn.addEventListener("click", () => {
  els.form.reset();
  endEditMode();
});

function onControlsChange() {
  render();
}

els.search.addEventListener("input", onControlsChange);
els.statusFilter.addEventListener("change", onControlsChange);
els.priorityFilter.addEventListener("change", onControlsChange);
els.sortBy.addEventListener("change", onControlsChange);

els.clearCompleted.addEventListener("click", clearCompleted);
els.clearAll.addEventListener("click", clearAll);

// Initial render
render();