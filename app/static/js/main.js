document.addEventListener('DOMContentLoaded', function() {
    const socket = io();

    let currentUserId = null;
    let currentRoomId = null;
    let currentRoomName = null;

    function $(id) {
        return document.getElementById(id);
    }

    function showScreen(screenId) {
        const screens = document.querySelectorAll('.screen');
        screens.forEach(s => {
            if (s.id === screenId) {
                s.classList.remove('hidden');
                s.style.display = 'flex';
            } else {
                s.classList.add('hidden');
                s.style.display = 'none';
            }
        });
    }

    function formatTime(isoString) {
        const date = new Date(isoString);
        return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    }

    function formatSize(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }

    function getFileIcon(ext) {
        const icons = {
            '.jpg': '🖼️', '.jpeg': '🖼️', '.png': '🖼️', '.gif': '🖼️',
            '.pdf': '📄', '.doc': '📄', '.docx': '📄',
            '.zip': '📦', '.rar': '📦', '.7z': '📦',
            '.mp3': '🎵', '.wav': '🎵',
            '.mp4': '🎬', '.avi': '🎬', '.mov': '🎬',
            '.txt': '📝', '.md': '📝'
        };
        return icons[ext.toLowerCase()] || '📎';
    }

    function addSystemMessage(text) {
        const msgDiv = document.createElement('div');
        msgDiv.className = 'message system';
        msgDiv.style.textAlign = 'center';
        msgDiv.style.color = '#888';
        msgDiv.style.fontSize = '12px';
        msgDiv.style.margin = '10px 0';
        msgDiv.textContent = text;
        $('messages').appendChild(msgDiv);
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    socket.on('connect', () => {
        console.log('Connected');
    });

    socket.on('connected', (data) => {
        currentUserId = data.user_id;
        $('user-id').textContent = data.user_id;
    });

    socket.on('nickname_set', (data) => {
        const displayName = data.nickname || currentUserId;
        $('lobby-username').textContent = displayName;
    });

    socket.on('room_created', (data) => {
        currentRoomId = data.room_id;
        currentRoomName = data.room_name;
        $('chat-room-name').textContent = data.room_name;
        $('chat-room-id').textContent = data.room_id;
        $('online-count').textContent = data.users.length;
        $('messages').innerHTML = '';
        showScreen('chat-screen');
    });

    socket.on('room_joined', (data) => {
        currentRoomId = data.room_id;
        currentRoomName = data.room_name;
        $('chat-room-name').textContent = data.room_name;
        $('chat-room-id').textContent = data.room_id;
        $('online-count').textContent = data.users.length;
        $('messages').innerHTML = '';
        showScreen('chat-screen');
    });

    socket.on('left_room', () => {
        currentRoomId = null;
        currentRoomName = null;
        showScreen('lobby-screen');
        socket.emit('get_rooms');
    });

    socket.on('new_message', (data) => {
        const isOwn = data.user_id === currentUserId;
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${isOwn ? 'own' : 'other'}`;
        
        if (data.type === 'text') {
            messageDiv.innerHTML = `
                <div class="message-header">
                    <span class="message-author">${data.nickname}</span>
                    <span class="message-time">${formatTime(data.timestamp)}</span>
                </div>
                <div class="message-content">${escapeHtml(data.message)}</div>
            `;
        } else if (data.type === 'file') {
            messageDiv.className += ' file-message';
            const fileUrl = `/upload/${data.file_id}${data.ext}`;
            messageDiv.innerHTML = `
                <div class="message-header">
                    <span class="message-author">${data.nickname}</span>
                    <span class="message-time">${formatTime(data.timestamp)}</span>
                </div>
                <div class="file-info">
                    <span class="file-icon">${getFileIcon(data.ext)}</span>
                    <div class="file-details">
                        <span class="file-name">${escapeHtml(data.filename)}</span>
                        <span class="file-size">${formatSize(data.size)}</span>
                    </div>
                </div>
            `;
            messageDiv.onclick = () => {
                window.open(fileUrl, '_blank');
            };
        }
        
        $('messages').appendChild(messageDiv);
        $('messages').scrollTop = $('messages').scrollHeight;
    });

    socket.on('user_joined', (data) => {
        $('online-count').textContent = data.users.length;
        addSystemMessage(`${data.nickname} 加入了聊天室`);
    });

    socket.on('user_left', (data) => {
        $('online-count').textContent = data.users.length;
        addSystemMessage(`${data.nickname} 离开了聊天室`);
    });

    socket.on('rooms_list', (data) => {
        const roomsList = $('rooms-list');
        roomsList.innerHTML = '';
        
        if (data.rooms.length === 0) {
            roomsList.innerHTML = '<p style="color: #888;">暂无聊天室</p>';
            return;
        }
        
        data.rooms.forEach(room => {
            const roomDiv = document.createElement('div');
            roomDiv.className = 'room-item';
            roomDiv.innerHTML = `
                <div class="room-name">${escapeHtml(room.name)}</div>
                <div class="room-id">${room.id}</div>
                <div class="user-count">在线: ${room.user_count}</div>
            `;
            roomDiv.onclick = function() {
                socket.emit('join_room', { room_id: room.id });
            };
            roomsList.appendChild(roomDiv);
        });
    });

    socket.on('error', (data) => {
        alert(data.message);
    });

    $('enter-btn').addEventListener('click', function() {
        const nickname = $('nickname').value.trim();
        socket.emit('set_nickname', { nickname });
        showScreen('lobby-screen');
        socket.emit('get_rooms');
    });

    $('create-room-btn').addEventListener('click', function() {
        const roomName = $('room-name').value.trim();
        socket.emit('create_room', { room_name: roomName });
        $('room-name').value = '';
    });

    $('join-room-btn').addEventListener('click', function() {
        const roomId = $('room-id-input').value.trim();
        if (roomId) {
            socket.emit('join_room', { room_id: roomId });
            $('room-id-input').value = '';
        }
    });

    $('back-btn').addEventListener('click', function() {
        socket.emit('leave_room');
    });

    $('send-btn').addEventListener('click', function() {
        const message = $('message-input').value.trim();
        if (message && currentRoomId) {
            socket.emit('send_message', { message });
            $('message-input').value = '';
        }
    });

    $('message-input').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            $('send-btn').click();
        }
    });

    $('file-input').addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (!file || !currentRoomId) return;
        
        const reader = new FileReader();
        reader.onload = function() {
            const base64 = reader.result.split(',')[1];
            socket.emit('upload_file', {
                filename: file.name,
                file_data: base64
            });
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    });

    $('nickname').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            $('enter-btn').click();
        }
    });

    $('room-name').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            $('create-room-btn').click();
        }
    });

    $('room-id-input').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            $('join-room-btn').click();
        }
    });
});
