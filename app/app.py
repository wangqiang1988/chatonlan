import os
import uuid
import datetime
from flask import Flask, render_template, request, jsonify, send_from_directory, send_file
from flask_socketio import SocketIO, join_room, leave_room, send, emit

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', os.urandom(24).hex())
app.config['UPLOAD_FOLDER'] = '/app/uploads'
app.config['MAX_CONTENT_LENGTH'] = 100 * 1024 * 1024

os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

socketio = SocketIO(app, cors_allowed_origins="*", max_http_buffer_size=100 * 1024 * 1024)

rooms = {}
user_sids = {}

def generate_user_id():
    return f"User-{uuid.uuid4().hex[:6].upper()}"

def generate_room_id():
    return f"ROOM-{uuid.uuid4().hex[:6].upper()}"

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/upload/<filename>')
def uploaded_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

@socketio.on('connect')
def handle_connect():
    user_id = generate_user_id()
    user_sids[request.sid] = {'user_id': user_id, 'nickname': None, 'room': None}
    emit('connected', {'user_id': user_id}, to=request.sid)

@socketio.on('disconnect')
def handle_disconnect():
    if request.sid in user_sids:
        user = user_sids[request.sid]
        if user['room']:
            leave_room(user['room'])
            if user['room'] in rooms:
                room = rooms[user['room']]
                room['users'].discard(request.sid)
                if not room['users']:
                    del rooms[user['room']]
                else:
                    emit('user_left', {
                        'user_id': user.get('user_id'),
                        'nickname': user.get('nickname'),
                        'users': get_room_users(user['room'])
                    }, to=user['room'])
        del user_sids[request.sid]

def get_room_users(room_id):
    if room_id not in rooms:
        return []
    return [user_sids.get(sid, {}).get('nickname') or user_sids.get(sid, {}).get('user_id') 
            for sid in rooms[room_id]['users']]

@socketio.on('set_nickname')
def handle_set_nickname(data):
    nickname = data.get('nickname', '').strip()
    if nickname:
        user_sids[request.sid]['nickname'] = nickname
    emit('nickname_set', {'nickname': nickname or user_sids[request.sid]['user_id']}, to=request.sid)

@socketio.on('create_room')
def handle_create_room(data):
    room_name = data.get('room_name', '').strip()
    room_id = generate_room_id()
    
    rooms[room_id] = {
        'id': room_id,
        'name': room_name or room_id,
        'users': set(),
        'created_at': datetime.datetime.now().isoformat()
    }
    
    join_room(room_id)
    user_sids[request.sid]['room'] = room_id
    rooms[room_id]['users'].add(request.sid)
    
    emit('room_created', {
        'room_id': room_id,
        'room_name': rooms[room_id]['name'],
        'users': get_room_users(room_id)
    }, to=request.sid)

@socketio.on('join_room')
def handle_join_room(data):
    room_id = data.get('room_id', '').strip().upper()
    
    if not room_id.startswith('ROOM-'):
        room_id = f"ROOM-{room_id}"
    
    if room_id not in rooms:
        emit('error', {'message': '聊天室不存在'}, to=request.sid)
        return
    
    join_room(room_id)
    user_sids[request.sid]['room'] = room_id
    rooms[room_id]['users'].add(request.sid)
    
    user = user_sids[request.sid]
    nickname = user.get('nickname') or user.get('user_id')
    
    emit('room_joined', {
        'room_id': room_id,
        'room_name': rooms[room_id]['name'],
        'users': get_room_users(room_id)
    }, to=request.sid)
    
    emit('user_joined', {
        'user_id': user.get('user_id'),
        'nickname': nickname,
        'users': get_room_users(room_id)
    }, to=room_id)

@socketio.on('leave_room')
def handle_leave_room():
    if request.sid in user_sids:
        user = user_sids[request.sid]
        room_id = user.get('room')
        
        if room_id and room_id in rooms:
            leave_room(room_id)
            rooms[room_id]['users'].discard(request.sid)
            
            if not rooms[room_id]['users']:
                del rooms[room_id]
            else:
                emit('user_left', {
                    'user_id': user.get('user_id'),
                    'nickname': user.get('nickname'),
                    'users': get_room_users(room_id)
                }, to=room_id)
        
        user['room'] = None
        emit('left_room', {}, to=request.sid)

@socketio.on('send_message')
def handle_message(data):
    if request.sid not in user_sids:
        return
    
    user = user_sids[request.sid]
    room_id = user.get('room')
    
    if not room_id or room_id not in rooms:
        emit('error', {'message': '请先加入聊天室'}, to=request.sid)
        return
    
    message = data.get('message', '').strip()
    if not message:
        return
    
    message_data = {
        'user_id': user.get('user_id'),
        'nickname': user.get('nickname') or user.get('user_id'),
        'message': message,
        'type': 'text',
        'timestamp': datetime.datetime.now().isoformat()
    }
    
    emit('new_message', message_data, to=room_id)

@socketio.on('upload_file')
def handle_file_upload(data):
    if request.sid not in user_sids:
        return
    
    user = user_sids[request.sid]
    room_id = user.get('room')
    
    if not room_id or room_id not in rooms:
        emit('error', {'message': '请先加入聊天室'}, to=request.sid)
        return
    
    filename = data.get('filename')
    file_data = data.get('file_data')
    
    if not filename or not file_data:
        emit('error', {'message': '文件上传失败'}, to=request.sid)
        return
    
    import base64
    try:
        file_bytes = base64.b64decode(file_data)
    except Exception:
        emit('error', {'message': '文件解码失败'}, to=request.sid)
        return
    
    file_id = uuid.uuid4().hex
    ext = os.path.splitext(filename)[1]
    save_filename = f"{file_id}{ext}"
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], save_filename)
    
    with open(filepath, 'wb') as f:
        f.write(file_bytes)
    
    message_data = {
        'user_id': user.get('user_id'),
        'nickname': user.get('nickname') or user.get('user_id'),
        'filename': filename,
        'file_id': file_id,
        'ext': ext,
        'size': len(file_bytes),
        'type': 'file',
        'timestamp': datetime.datetime.now().isoformat()
    }
    
    emit('new_message', message_data, to=room_id)

@socketio.on('get_rooms')
def handle_get_rooms():
    room_list = [
        {'id': rid, 'name': r['name'], 'user_count': len(r['users'])}
        for rid, r in rooms.items()
    ]
    emit('rooms_list', {'rooms': room_list}, to=request.sid)

if __name__ == '__main__':
    socketio.run(app, host='0.0.0.0', port=5000, debug=True)
