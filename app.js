// ===== State Management =====
let tasks = JSON.parse(localStorage.getItem('chrono_tasks')) || [];
let events = JSON.parse(localStorage.getItem('chrono_events')) || [];
let theme = localStorage.getItem('chrono_theme') || 'light';
let currentMonth = new Date().getMonth();
let currentYear = new Date().getFullYear();

// ===== Initialization =====
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initNav();
    initModals();
    updateDashboard();
    renderCalendar();
    renderTasks();
    startReminderService();
    
    // Update header date
    document.getElementById('current-date-display').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
});

// ===== Theme Handling =====
function initTheme() {
    const themeCheckbox = document.getElementById('checkbox');
    if (theme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        themeCheckbox.checked = true;
    }
    
    themeCheckbox.addEventListener('change', function(e) {
        if(e.target.checked) {
            document.documentElement.setAttribute('data-theme', 'dark');
            localStorage.setItem('chrono_theme', 'dark');
        } else {
            document.documentElement.removeAttribute('data-theme');
            localStorage.setItem('chrono_theme', 'light');
        }    
    });
}

// ===== Navigation =====
function initNav() {
    const navLinks = document.querySelectorAll('.nav-links li');
    const addBtn = document.getElementById('add-btn');
    const addBtnText = document.getElementById('add-btn-text');
    const pageTitle = document.getElementById('page-title');

    navLinks.forEach(link => {
        link.addEventListener('click', () => {
            // Update active link
            navLinks.forEach(l => l.classList.remove('active'));
            link.classList.add('active');
            
            // Show target view
            const targetView = link.getAttribute('data-view');
            document.querySelectorAll('.view-section').forEach(view => {
                view.classList.remove('active');
            });
            document.getElementById(`view-${targetView}`).classList.add('active');
            
            // Update Header & FAB
            if (targetView === 'dashboard') {
                pageTitle.textContent = 'Dashboard';
                addBtn.style.display = 'none';
                updateDashboard();
            } else if (targetView === 'schedule') {
                pageTitle.textContent = 'Schedule';
                addBtn.style.display = 'inline-flex';
                addBtnText.textContent = 'Add Event';
                addBtn.onclick = () => openModal('event-modal');
                renderCalendar();
            } else if (targetView === 'tasks') {
                pageTitle.textContent = 'Tasks';
                addBtn.style.display = 'inline-flex';
                addBtnText.textContent = 'Add Task';
                addBtn.onclick = () => openModal('task-modal');
                renderTasks();
            }
        });
    });
}

// ===== Modals =====
function initModals() {
    // Close Modals
    document.querySelectorAll('.close-modal, .close-modal-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.target.closest('.modal-overlay').classList.remove('active');
        });
    });

    // Task Checklist
    document.getElementById('add-checklist-item').addEventListener('click', () => {
        const container = document.getElementById('checklist-container');
        const id = Date.now();
        container.insertAdjacentHTML('beforeend', `
            <div class="checklist-item" data-id="${id}">
                <input type="checkbox" class="cl-check">
                <input type="text" class="cl-text" placeholder="Subtask item" required>
                <button type="button" class="btn-icon" onclick="this.parentElement.remove()"><i class="fa-solid fa-trash"></i></button>
            </div>
        `);
    });

    // Task Form Submit
    document.getElementById('task-form').addEventListener('submit', handleTaskSubmit);

    // Event Form Submit
    document.getElementById('event-form').addEventListener('submit', handleEventSubmit);
    
    // Filters
    document.getElementById('task-filter-status').addEventListener('change', renderTasks);
    document.getElementById('task-filter-priority').addEventListener('change', renderTasks);
}

function openModal(id) {
    document.getElementById(id).classList.add('active');
    if (id === 'task-modal') {
        document.getElementById('task-form').reset();
        document.getElementById('task-id').value = '';
        document.getElementById('checklist-container').innerHTML = '';
        document.getElementById('task-modal-title').textContent = 'Add Task';
    } else if (id === 'event-modal') {
        document.getElementById('event-form').reset();
        document.getElementById('event-id').value = '';
        document.getElementById('event-modal-title').textContent = 'Add Event';
    }
}

// ===== Dashboard =====
function updateDashboard() {
    const today = new Date();
    today.setHours(0,0,0,0);
    
    // Calculate Completion
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(t => t.completed).length;
    const percent = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);
    
    document.getElementById('dash-completion-text').textContent = `${percent}%`;
    const circle = document.querySelector('.progress-ring__circle');
    const radius = circle.r.baseVal.value;
    const circumference = radius * 2 * Math.PI;
    const offset = circumference - (percent / 100) * circumference;
    circle.style.strokeDashoffset = offset;

    // Today's Schedule
    const dashEvents = document.getElementById('dash-today-schedule');
    const todaysEvents = events.filter(e => {
        const eDate = new Date(e.date);
        return eDate.getDate() === today.getDate() && 
               eDate.getMonth() === today.getMonth() && 
               eDate.getFullYear() === today.getFullYear();
    }).sort((a,b) => a.time.localeCompare(b.time));

    dashEvents.innerHTML = todaysEvents.length ? todaysEvents.map(e => `
        <div class="event-item">
            <h4>${e.title}</h4>
            <p><i class="fa-regular fa-clock"></i> ${e.time || 'All Day'}</p>
        </div>
    `).join('') : '<p class="empty-state">No events today</p>';

    // Tasks (Upcoming & Overdue)
    const now = new Date();
    const pendingTasks = tasks.filter(t => !t.completed);
    
    const upcoming = pendingTasks.filter(t => new Date(t.deadline) >= now).sort((a,b) => new Date(a.deadline) - new Date(b.deadline)).slice(0,5);
    const overdue = pendingTasks.filter(t => new Date(t.deadline) < now).sort((a,b) => new Date(b.deadline) - new Date(a.deadline));

    document.getElementById('dash-upcoming-tasks').innerHTML = upcoming.length ? upcoming.map(createTaskHTML).join('') : '<p class="empty-state">All caught up!</p>';
    document.getElementById('dash-overdue-tasks').innerHTML = overdue.length ? overdue.map(createTaskHTML).join('') : '<p class="empty-state">No overdue tasks</p>';
    
    attachTaskListeners();
}

// ===== Tasks =====
function handleTaskSubmit(e) {
    e.preventDefault();
    
    const id = document.getElementById('task-id').value || Date.now().toString();
    const title = document.getElementById('task-title').value;
    const desc = document.getElementById('task-desc').value;
    const deadline = document.getElementById('task-deadline').value;
    const priority = document.getElementById('task-priority').value;
    
    const checklist = [];
    document.querySelectorAll('.checklist-item').forEach(item => {
        checklist.push({
            text: item.querySelector('.cl-text').value,
            completed: item.querySelector('.cl-check').checked
        });
    });
    
    const taskIndex = tasks.findIndex(t => t.id === id);
    const taskObj = { id, title, desc, deadline, priority, checklist, completed: false, notified: false };
    
    if (taskIndex >= 0) {
        taskObj.completed = tasks[taskIndex].completed;
        taskObj.notified = tasks[taskIndex].notified;
        tasks[taskIndex] = taskObj;
    } else {
        tasks.push(taskObj);
    }
    
    saveTasks();
    document.getElementById('task-modal').classList.remove('active');
    renderTasks();
    if(document.getElementById('view-dashboard').classList.contains('active')) updateDashboard();
}

function renderTasks() {
    const container = document.getElementById('full-task-list');
    if(!container) return; // Not on task view
    
    const statusFilter = document.getElementById('task-filter-status').value;
    const prioFilter = document.getElementById('task-filter-priority').value;
    
    let filtered = tasks;
    if (statusFilter === 'pending') filtered = filtered.filter(t => !t.completed);
    if (statusFilter === 'completed') filtered = filtered.filter(t => t.completed);
    if (prioFilter !== 'all') filtered = filtered.filter(t => t.priority === prioFilter);
    
    // Sort: Pending first, then by deadline
    filtered.sort((a, b) => {
        if(a.completed === b.completed) {
            return new Date(a.deadline) - new Date(b.deadline);
        }
        return a.completed ? 1 : -1;
    });

    container.innerHTML = filtered.length ? filtered.map(createTaskHTML).join('') : '<p class="empty-state">No tasks found</p>';
    attachTaskListeners();
}

function createTaskHTML(t) {
    const dateStr = new Date(t.deadline).toLocaleString();
    const clTotal = t.checklist.length;
    const clDone = t.checklist.filter(c => c.completed).length;
    
    let clHTML = '';
    if (clTotal > 0) {
        clHTML = `<div class="task-checklist">
            <p style="font-size:0.8rem; margin-bottom:5px;">Checklist (${clDone}/${clTotal})</p>
            ${t.checklist.map((c, i) => `
                <div class="checklist-item">
                    <input type="checkbox" ${c.completed ? 'checked' : ''} onchange="toggleSubtask('${t.id}', ${i})">
                    <span style="${c.completed ? 'text-decoration:line-through;color:var(--text-muted)' : ''}">${c.text}</span>
                </div>
            `).join('')}
        </div>`;
    }

    return `
        <div class="task-item">
            <div class="task-header">
                <div class="task-title-area">
                    <input type="checkbox" class="task-checkbox" ${t.completed ? 'checked' : ''} data-id="${t.id}">
                    <div>
                        <div class="task-title ${t.completed ? 'completed' : ''}">${t.title}</div>
                        ${t.desc ? `<div style="font-size:0.85rem; color:var(--text-muted); margin-top:0.25rem;">${t.desc}</div>` : ''}
                    </div>
                </div>
                <div class="task-actions">
                    <button class="btn-icon" onclick="editTask('${t.id}')"><i class="fa-solid fa-pen"></i></button>
                    <button class="btn-icon" onclick="deleteTask('${t.id}')"><i class="fa-solid fa-trash"></i></button>
                </div>
            </div>
            <div class="task-meta">
                <span class="badge ${t.priority}">${t.priority}</span>
                <span><i class="fa-regular fa-calendar"></i> ${dateStr}</span>
            </div>
            ${clHTML}
        </div>
    `;
}

function attachTaskListeners() {
    document.querySelectorAll('.task-checkbox').forEach(chk => {
        chk.addEventListener('change', (e) => {
            const id = e.target.getAttribute('data-id');
            const task = tasks.find(t => t.id === id);
            if(task) {
                task.completed = e.target.checked;
                saveTasks();
                renderTasks();
                if(document.getElementById('view-dashboard').classList.contains('active')) updateDashboard();
            }
        });
    });
}

function toggleSubtask(taskId, subIdx) {
    const task = tasks.find(t => t.id === taskId);
    if(task && task.checklist[subIdx]) {
        task.checklist[subIdx].completed = !task.checklist[subIdx].completed;
        saveTasks();
        renderTasks();
    }
}

function editTask(id) {
    const t = tasks.find(x => x.id === id);
    if(!t) return;
    
    document.getElementById('task-id').value = t.id;
    document.getElementById('task-title').value = t.title;
    document.getElementById('task-desc').value = t.desc;
    document.getElementById('task-deadline').value = t.deadline;
    document.getElementById('task-priority').value = t.priority;
    
    const clContainer = document.getElementById('checklist-container');
    clContainer.innerHTML = '';
    t.checklist.forEach(c => {
        const cid = Date.now() + Math.random();
        clContainer.insertAdjacentHTML('beforeend', `
            <div class="checklist-item" data-id="${cid}">
                <input type="checkbox" class="cl-check" ${c.completed ? 'checked' : ''}>
                <input type="text" class="cl-text" value="${c.text}" required>
                <button type="button" class="btn-icon" onclick="this.parentElement.remove()"><i class="fa-solid fa-trash"></i></button>
            </div>
        `);
    });
    
    document.getElementById('task-modal-title').textContent = 'Edit Task';
    document.getElementById('task-modal').classList.add('active');
}

function deleteTask(id) {
    if(confirm('Are you sure you want to delete this task?')) {
        tasks = tasks.filter(t => t.id !== id);
        saveTasks();
        renderTasks();
        if(document.getElementById('view-dashboard').classList.contains('active')) updateDashboard();
    }
}

function saveTasks() {
    localStorage.setItem('chrono_tasks', JSON.stringify(tasks));
}

// ===== Schedule (Calendar) =====
document.getElementById('prev-month').addEventListener('click', () => {
    currentMonth--;
    if (currentMonth < 0) { currentMonth = 11; currentYear--; }
    renderCalendar();
});

document.getElementById('next-month').addEventListener('click', () => {
    currentMonth++;
    if (currentMonth > 11) { currentMonth = 0; currentYear++; }
    renderCalendar();
});

document.getElementById('today-btn').addEventListener('click', () => {
    currentMonth = new Date().getMonth();
    currentYear = new Date().getFullYear();
    renderCalendar();
});

function renderCalendar() {
    const grid = document.getElementById('calendar-grid');
    if(!grid) return;
    
    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    document.getElementById('calendar-month-year').textContent = `${monthNames[currentMonth]} ${currentYear}`;
    
    grid.innerHTML = '';
    
    const firstDay = new Date(currentYear, currentMonth, 1).getDay();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();
    
    const today = new Date();
    
    // Previous month days
    for (let i = firstDay - 1; i >= 0; i--) {
        const d = daysInPrevMonth - i;
        grid.innerHTML += `<div class="calendar-cell other-month"><div class="day-number">${d}</div></div>`;
    }
    
    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
        const isToday = d === today.getDate() && currentMonth === today.getMonth() && currentYear === today.getFullYear();
        
        // Find events for this day
        const dayStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const dayEvents = events.filter(e => e.date === dayStr).sort((a,b) => a.time.localeCompare(b.time));
        
        let eventsHTML = dayEvents.slice(0,3).map(e => `<div class="cal-event">${e.time ? e.time+' ' : ''}${e.title}</div>`).join('');
        if(dayEvents.length > 3) {
            eventsHTML += `<div class="cal-event" style="background:transparent; color:var(--primary); text-align:center;">+${dayEvents.length - 3} more</div>`;
        }
        
        grid.innerHTML += `
            <div class="calendar-cell ${isToday ? 'today' : ''}" onclick="openDayModal('${dayStr}')">
                <div class="day-number">${d}</div>
                ${eventsHTML}
            </div>
        `;
    }
    
    // Next month days
    const totalCells = firstDay + daysInMonth;
    const nextDays = 42 - totalCells; // 6 rows * 7 cols
    for (let d = 1; d <= nextDays; d++) {
        grid.innerHTML += `<div class="calendar-cell other-month"><div class="day-number">${d}</div></div>`;
    }
}

function handleEventSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('event-id').value || Date.now().toString();
    const title = document.getElementById('event-title').value;
    const date = document.getElementById('event-date').value;
    const time = document.getElementById('event-time').value;
    const desc = document.getElementById('event-desc').value;
    
    const evtIndex = events.findIndex(x => x.id === id);
    const evtObj = { id, title, date, time, desc };
    
    if (evtIndex >= 0) events[evtIndex] = evtObj;
    else events.push(evtObj);
    
    saveEvents();
    document.getElementById('event-modal').classList.remove('active');
    renderCalendar();
    
    // If Day modal is open and showing this date, refresh it
    const dayModal = document.getElementById('day-modal');
    if(dayModal.classList.contains('active')) {
        openDayModal(date);
    }
}

function saveEvents() {
    localStorage.setItem('chrono_events', JSON.stringify(events));
}

function openDayModal(dateStr) {
    const dayEvents = events.filter(e => e.date === dateStr).sort((a,b) => a.time.localeCompare(b.time));
    document.getElementById('day-modal-title').textContent = `Events for ${dateStr}`;
    
    let html = '';
    if(dayEvents.length === 0) {
        html = `<p class="empty-state">No events for this day.</p>`;
    } else {
        html = dayEvents.map(e => `
            <div class="task-item" style="flex-direction:row; justify-content:space-between; align-items:center;">
                <div>
                    <h4 style="margin:0">${e.title}</h4>
                    <p style="margin:0; font-size:0.85rem; color:var(--text-muted)">
                        <i class="fa-regular fa-clock"></i> ${e.time || 'All Day'}
                    </p>
                    ${e.desc ? `<p style="margin-top:0.5rem; font-size:0.85rem;">${e.desc}</p>` : ''}
                </div>
                <div class="task-actions">
                    <button class="btn-icon" onclick="editEvent('${e.id}')"><i class="fa-solid fa-pen"></i></button>
                    <button class="btn-icon" onclick="deleteEvent('${e.id}', '${dateStr}')"><i class="fa-solid fa-trash"></i></button>
                </div>
            </div>
        `).join('');
    }
    
    // Add button
    html += `<div style="margin-top: 1.5rem; text-align:center;">
                <button class="btn-primary" onclick="prepareAddEvent('${dateStr}')"><i class="fa-solid fa-plus"></i> Add Event</button>
             </div>`;
             
    document.getElementById('day-events-list').innerHTML = html;
    document.getElementById('day-modal').classList.add('active');
}

window.prepareAddEvent = function(dateStr) {
    document.getElementById('day-modal').classList.remove('active');
    openModal('event-modal');
    document.getElementById('event-date').value = dateStr;
};

window.editEvent = function(id) {
    const e = events.find(x => x.id === id);
    if(!e) return;
    
    document.getElementById('day-modal').classList.remove('active');
    document.getElementById('event-id').value = e.id;
    document.getElementById('event-title').value = e.title;
    document.getElementById('event-date').value = e.date;
    document.getElementById('event-time').value = e.time;
    document.getElementById('event-desc').value = e.desc;
    
    document.getElementById('event-modal-title').textContent = 'Edit Event';
    document.getElementById('event-modal').classList.add('active');
}

window.deleteEvent = function(id, dateStr) {
    if(confirm('Delete this event?')) {
        events = events.filter(e => e.id !== id);
        saveEvents();
        renderCalendar();
        openDayModal(dateStr); // Refresh day modal
    }
}

// ===== Reminder System =====
function startReminderService() {
    // Check every minute
    setInterval(checkReminders, 60000);
    checkReminders(); // Initial check
}

function checkReminders() {
    const now = new Date();
    const reminderTimeMinutes = 30; // Default 30 mins before deadline
    
    tasks.filter(t => !t.completed && !t.notified).forEach(t => {
        const deadline = new Date(t.deadline);
        const timeDiff = deadline - now;
        const minutesLeft = Math.floor(timeDiff / 1000 / 60);
        
        if (minutesLeft <= reminderTimeMinutes && minutesLeft >= 0) {
            showNotification(t);
            t.notified = true;
            saveTasks();
        }
    });
}

function showNotification(task) {
    const container = document.getElementById('notification-container');
    const notifId = `notif-${Date.now()}`;
    
    const isUrgent = task.priority === 'urgent' || task.priority === 'high';
    
    const html = `
        <div class="notification ${isUrgent ? 'urgent' : ''}" id="${notifId}">
            <div class="notif-header">
                <div class="notif-title"><i class="fa-solid fa-bell"></i> ${task.title}</div>
                <div class="notif-close" onclick="document.getElementById('${notifId}').remove()"><i class="fa-solid fa-xmark"></i></div>
            </div>
            <div class="notif-body">
                Deadline approaching at ${new Date(task.deadline).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
            </div>
            <div class="notif-actions">
                <button class="btn-notif-start" onclick="document.getElementById('${notifId}').remove()">Start</button>
                <button class="btn-notif-later" onclick="remindLater('${task.id}', '${notifId}')">Remind Later</button>
                <button class="btn-notif-done" onclick="completeTaskFromNotif('${task.id}', '${notifId}')">Complete</button>
            </div>
        </div>
    `;
    
    container.insertAdjacentHTML('beforeend', html);
}

window.remindLater = function(taskId, notifId) {
    const t = tasks.find(x => x.id === taskId);
    if(t) {
        t.notified = false; // Reset so it reminds again
        // Ideally we would add e.g. 15 mins to deadline or have a specific "snooze" logic
        // For simplicity, we just clear notified flag and it will trigger again if still within 30 mins,
        // Actually, to prevent spam, let's bump the deadline 15 mins forward or just remove the notif.
        // Let's add 15 mins to deadline for "Snooze"
        const currentDeadline = new Date(t.deadline);
        currentDeadline.setMinutes(currentDeadline.getMinutes() + 15);
        t.deadline = currentDeadline.toISOString().slice(0, 16); 
        saveTasks();
        renderTasks();
        if(document.getElementById('view-dashboard').classList.contains('active')) updateDashboard();
    }
    document.getElementById(notifId).remove();
}

window.completeTaskFromNotif = function(taskId, notifId) {
    const t = tasks.find(x => x.id === taskId);
    if(t) {
        t.completed = true;
        saveTasks();
        renderTasks();
        if(document.getElementById('view-dashboard').classList.contains('active')) updateDashboard();
    }
    document.getElementById(notifId).remove();
}
