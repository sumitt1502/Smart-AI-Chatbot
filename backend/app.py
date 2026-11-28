import os
import time
import sqlite3
from datetime import datetime, timedelta, timezone

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from pwdlib import PasswordHash
from pydantic import BaseModel, Field

from chatbot import ask_ai

load_dotenv()

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE = os.path.join(BASE_DIR, "users.db")

SQL_PRACTICE_DATABASE = os.path.join(BASE_DIR, "sql_practice.db")

app = FastAPI(title="Smart AI Chatbot")

# Security setup
password_hash = PasswordHash.recommended()
security = HTTPBearer()


# --- Database Dependency ---
def get_db():
    conn = sqlite3.connect(
        DATABASE,
        check_same_thread=False
        
    )
    conn.row_factory = sqlite3.Row

    # Enable foreign key support
    conn.execute("PRAGMA foreign_keys = ON")

    try:
        yield conn
    finally:
        conn.close()
# --- Database Initialization ---
def init_db():
    with sqlite3.connect(DATABASE) as conn:
        conn.execute("PRAGMA foreign_keys = ON;")
        
        # Create users table
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)
        
        # Create messages table linked to user_id
        conn.execute("""
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
                content TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            )
        """)
        # Create student_profiles table
        conn.execute("""
            CREATE TABLE IF NOT EXISTS student_profiles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL UNIQUE,
                education TEXT,
                career_id INTEGER,
                experience_level TEXT,
                created_at TEXT NOT NULL,

                FOREIGN KEY (user_id)
                    REFERENCES users(id)
                    ON DELETE CASCADE,

                FOREIGN KEY (career_id)
                    REFERENCES careers(id)
                    ON DELETE SET NULL
            )
        """)
        # Create skills table
        conn.execute("""
            CREATE TABLE IF NOT EXISTS skills (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                skill_name TEXT NOT NULL UNIQUE
            )
        """)
        conn.executemany("""
            INSERT OR IGNORE INTO skills (skill_name)
            VALUES (?)
        """, [
            ("Python",),
            ("Java",),
            ("SQL",),
            ("Machine Learning",),
            ("Excel",),
            ("HTML",),
            ("CSS",),
            ("JavaScript",)
        ])
        
       # Create quiz_questions table
        conn.execute("""
            CREATE TABLE IF NOT EXISTS quiz_questions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                skill_id INTEGER NOT NULL,
                question TEXT NOT NULL,
                option_a TEXT NOT NULL,
                option_b TEXT NOT NULL,
                option_c TEXT NOT NULL,
                option_d TEXT NOT NULL,
                correct_option TEXT NOT NULL,
                explanation TEXT,

                FOREIGN KEY (skill_id)
                    REFERENCES skills(id)
                    ON DELETE CASCADE,

                CHECK(correct_option IN ('A', 'B', 'C', 'D'))
            )
        """)
        
        # Create quiz_attempts table
        conn.execute("""
            CREATE TABLE IF NOT EXISTS quiz_attempts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                skill_id INTEGER NOT NULL,
                score INTEGER NOT NULL,
                total_questions INTEGER NOT NULL,
                percentage REAL NOT NULL,
                attempted_at TEXT NOT NULL,

                FOREIGN KEY (user_id)
                    REFERENCES users(id)
                    ON DELETE CASCADE,

                FOREIGN KEY (skill_id)
                    REFERENCES skills(id)
                    ON DELETE CASCADE
            )
        """)
        
        # Insert default SQL quiz questions

        sql_questions = [
            (
                "Which SQL command retrieves data from a table?",
                "INSERT", "UPDATE", "SELECT", "DELETE",
                "C",
                "SELECT is used to retrieve data from a database."
            ),
            (
                "Which SQL command removes a table?",
                "DELETE", "DROP", "UPDATE", "INSERT",
                "B",
                "DROP removes an entire table from the database."
            ),
            (
                "Which clause filters records in SQL?",
                "ORDER BY", "GROUP BY", "WHERE", "JOIN",
                "C",
                "WHERE is used to filter records based on conditions."
            ),
            (
                "Which function counts the number of rows?",
                "SUM()", "COUNT()", "AVG()", "MAX()",
                "B",
                "COUNT() returns the number of rows."
            ),
            (
                "Which command adds new records to a table?",
                "INSERT", "SELECT", "DROP", "ALTER",
                "A",
                "INSERT is used to add new records."
            )
        ]

        for question_data in sql_questions:

            conn.execute("""
                INSERT INTO quiz_questions (
                    skill_id,
                    question,
                    option_a,
                    option_b,
                    option_c,
                    option_d,
                    correct_option,
                    explanation
                )
                SELECT
                    (SELECT id FROM skills WHERE skill_name = 'SQL'),
                    ?, ?, ?, ?, ?, ?, ?
                WHERE NOT EXISTS (
                    SELECT 1 FROM quiz_questions
                    WHERE question = ?
                )
            """, (*question_data, question_data[0]))
                
        # Create student_skills table
        conn.execute("""
            CREATE TABLE IF NOT EXISTS student_skills (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                skill_id INTEGER NOT NULL,

                FOREIGN KEY (student_id)
                    REFERENCES student_profiles(id)
                    ON DELETE CASCADE,

                FOREIGN KEY (skill_id)
                    REFERENCES skills(id)
                    ON DELETE CASCADE,

                UNIQUE(student_id, skill_id)
            )
        """)
        
                # Create SQL exercise progress table
        conn.execute("""
            CREATE TABLE IF NOT EXISTS sql_exercise_progress (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                exercise_id INTEGER NOT NULL,
                is_completed INTEGER DEFAULT 0,
                completed_at TEXT,

                FOREIGN KEY (user_id)
                    REFERENCES users(id)
                    ON DELETE CASCADE,

                UNIQUE(user_id, exercise_id)
            )
        """)
        # Create careers table
        conn.execute("""
            CREATE TABLE IF NOT EXISTS careers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                career_name TEXT NOT NULL UNIQUE,
                description TEXT
            )
        """)
# Insert default careers
        conn.executemany("""
            INSERT OR IGNORE INTO careers (career_name, description)
            VALUES (?, ?)
        """, [
            ("Data Analyst", "Analyze data and generate useful insights."),
            ("Data Scientist", "Build data-driven models using statistics and machine learning."),
            ("Web Developer", "Develop and maintain websites and web applications."),
            ("Machine Learning Engineer", "Build and deploy machine learning models."),
            ("Python Developer", "Develop applications using Python.")
        ])
        
        # Create career_required_skills table
        conn.execute("""
            CREATE TABLE IF NOT EXISTS career_required_skills (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                career_id INTEGER NOT NULL,
                skill_id INTEGER NOT NULL,

                FOREIGN KEY (career_id)
                    REFERENCES careers(id)
                    ON DELETE CASCADE,

                FOREIGN KEY (skill_id)
                    REFERENCES skills(id)
                    ON DELETE CASCADE,

                UNIQUE(career_id, skill_id)
            )
        """)
        
        # Insert career required skills
        conn.executemany("""
            INSERT OR IGNORE INTO career_required_skills
            (career_id, skill_id)

            SELECT careers.id, skills.id
            FROM careers, skills
            WHERE careers.career_name = ?
            AND skills.skill_name = ?
        """, [
            ("Data Analyst", "Python"),
            ("Data Analyst", "SQL"),
            ("Data Analyst", "Excel"),

            ("Data Scientist", "Python"),
            ("Data Scientist", "SQL"),
            ("Data Scientist", "Machine Learning"),

            ("Web Developer", "HTML"),
            ("Web Developer", "CSS"),
            ("Web Developer", "JavaScript"),

            ("Machine Learning Engineer", "Python"),
            ("Machine Learning Engineer", "Machine Learning"),
            ("Machine Learning Engineer", "SQL"),

            ("Python Developer", "Python")
        ])
        
        # Create conversations table
        conn.execute("""
            CREATE TABLE IF NOT EXISTS conversations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                title TEXT NOT NULL DEFAULT 'New Chat',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,

                FOREIGN KEY (user_id)
                    REFERENCES users(id)
                    ON DELETE CASCADE
            )
        """)
        
        # Check messages table columns
        columns = [
            row[1]
            for row in conn.execute("PRAGMA table_info(messages)").fetchall()
        ]

        # Add conversation_id column if it does not exist
        if "conversation_id" not in columns:
            conn.execute("""
                ALTER TABLE messages
                ADD COLUMN conversation_id INTEGER
                REFERENCES conversations(id)
                ON DELETE CASCADE
            """)

        # Find messages that are not linked to any conversation
        users = conn.execute("""
            SELECT DISTINCT user_id
            FROM messages
            WHERE conversation_id IS NULL
        """).fetchall()

        # Create a previous chat conversation for each affected user
        for user in users:
            user_id = user[0]
            now = datetime.now(timezone.utc).isoformat()

            cursor = conn.execute("""
                INSERT INTO conversations
                (user_id, title, created_at, updated_at)
                VALUES (?, ?, ?, ?)
            """, (user_id, "Previous Chat", now, now))

            conversation_id = cursor.lastrowid

            # Link old messages to the newly created conversation
            conn.execute("""
                UPDATE messages
                SET conversation_id = ?
                WHERE user_id = ?
                AND conversation_id IS NULL
            """, (conversation_id, user_id))

        conn.commit()
init_db()

# --- SQL Practice Database Initialization ---

def init_sql_practice_db():

    with sqlite3.connect(SQL_PRACTICE_DATABASE) as conn:

        conn.execute("""
            CREATE TABLE IF NOT EXISTS Employees (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                department TEXT NOT NULL,
                salary INTEGER NOT NULL
            )
        """)

        conn.executemany("""
            INSERT OR IGNORE INTO Employees
            (id, name, department, salary)
            VALUES (?, ?, ?, ?)
        """, [
            (1, "Rahul", "IT", 45000),
            (2, "Priya", "HR", 35000),
            (3, "Amit", "IT", 55000),
            (4, "Neha", "Finance", 40000),
            (5, "Rohit", "HR", 30000)
        ])

        conn.commit()


init_sql_practice_db()


# --- Auth Dependency ---
def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: sqlite3.Connection = Depends(get_db)
):
    token = credentials.credentials
    secret_key = os.getenv("JWT_SECRET_KEY")

    if not secret_key:
        raise HTTPException(
            status_code=500,
            detail="JWT secret key is not configured."
        )

    try:
        payload = jwt.decode(
            token,
            secret_key,
            algorithms=["HS256"]
        )

        user_id = payload.get("sub")

        if not user_id:
            raise HTTPException(
                status_code=401,
                detail="Invalid authentication token."
            )

    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=401,
            detail="Your session has expired. Please login again."
        )

    except jwt.InvalidTokenError as e:
        print("JWT ERROR:", repr(e))

        raise HTTPException(
            status_code=401,
            detail="Invalid authentication token."
    )

    user = db.execute(
        "SELECT id, username, email FROM users WHERE id = ?",
        (user_id,)
    ).fetchone()

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="User account not found."
        )

    return dict(user)


# --- CORS Middleware ---
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:5500",
        "http://localhost:5500",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


# --- Request/Response Models ---
class SignupRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: str
    password: str


class ChatMessage(BaseModel):
    role: str
    text: str


class ChatRequest(BaseModel):
    question: str = Field(max_length=4000)
    history: list[ChatMessage] = Field(default_factory=list)
    conversation_id: int | None = None


class StudentProfileRequest(BaseModel):
    education: str
    career_id: int
    experience_level: str
    
    
class StudentSkillsRequest(BaseModel):
    skill_ids: list[int]
    
class LearnSkillRequest(BaseModel):
    skill_id: int = Field(gt=0)
    
class QuizAnswer(BaseModel):
    question_id: int
    selected_option: str = Field(pattern="^[A-D]$")


class QuizSubmitRequest(BaseModel):
    answers: list[QuizAnswer] = Field(min_length=1)
    
class SQLPracticeRequest(BaseModel):
    query: str = Field(min_length=1, max_length=2000)
    
class SQLExerciseCheckRequest(BaseModel):
    exercise_id: int
    query: str = Field(min_length=1, max_length=2000)
    
    # Expected SQL answers for exercises
SQL_EXERCISES = {
    1: "SELECT * FROM Employees;",
    2: "SELECT * FROM Employees WHERE department = 'IT';",
    3: "SELECT * FROM Employees WHERE salary > 40000;",
    4: "SELECT * FROM Employees ORDER BY salary DESC;"
}

# --- Endpoints ---
@app.get("/careers")
def get_careers(
    db: sqlite3.Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    careers = db.execute("""
        SELECT id, career_name, description
        FROM careers
        ORDER BY id
    """).fetchall()

    return {
        "careers": [dict(career) for career in careers]
    }


@app.get("/skills")
def get_skills(
    db: sqlite3.Connection = Depends(get_db),
        current_user: dict = Depends(get_current_user)
):
    skills = db.execute("""
        SELECT id, skill_name
        FROM skills
        ORDER BY id
    """).fetchall()

    return {
        "skills": [dict(skill) for skill in skills]
    }

@app.get("/quiz/sql/questions")
def get_sql_questions(
    db: sqlite3.Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    questions = db.execute("""
        SELECT
            id,
            question,
            option_a,
            option_b,
            option_c,
            option_d
        FROM quiz_questions
        WHERE skill_id = (
            SELECT id FROM skills
            WHERE skill_name = 'SQL'
        )
        ORDER BY id
    """).fetchall()

    return {
        "total_questions": len(questions),
        "questions": [dict(q) for q in questions]
    }

@app.post("/quiz/sql/submit")
def submit_sql_quiz(
    request: QuizSubmitRequest,
    db: sqlite3.Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    sql_skill = db.execute("""
        SELECT id FROM skills
        WHERE skill_name = 'SQL'
    """).fetchone()

    if not sql_skill:
        raise HTTPException(status_code=404, detail="SQL skill not found.")

    answers = request.answers
    question_ids = [answer.question_id for answer in answers]

    if len(question_ids) != len(set(question_ids)):
        raise HTTPException(
            status_code=400,
            detail="Duplicate question IDs are not allowed."
        )

    questions = db.execute("""
        SELECT id, correct_option, explanation
        FROM quiz_questions
        WHERE skill_id = ?
    """, (sql_skill["id"],)).fetchall()

    question_map = {q["id"]: q for q in questions}

    if any(qid not in question_map for qid in question_ids):
        raise HTTPException(
            status_code=400,
            detail="Invalid question ID."
        )

    score = 0
    results = []

    for answer in answers:
        question = question_map[answer.question_id]
        is_correct = answer.selected_option == question["correct_option"]

        if is_correct:
            score += 1

        results.append({
            "question_id": answer.question_id,
            "selected_option": answer.selected_option,
            "correct_option": question["correct_option"],
            "is_correct": is_correct,
            "explanation": question["explanation"]
        })

    total = len(answers)
    percentage = (score / total) * 100

    db.execute("""
        INSERT INTO quiz_attempts (
            user_id, skill_id, score,
            total_questions, percentage, attempted_at
        )
        VALUES (?, ?, ?, ?, ?, ?)
    """, (
        current_user["id"],
        sql_skill["id"],
        score,
        total,
        percentage,
        datetime.now().isoformat()
    ))

    db.commit()

    return {
        "score": score,
        "total_questions": total,
        "percentage": percentage,
        "results": results
    }

@app.post("/signup")
def signup(
    request: SignupRequest,
    db: sqlite3.Connection = Depends(get_db)
):
    username = request.username.strip()
    email = request.email.strip().lower()
    password = request.password

    if len(username) < 3:
        raise HTTPException(
            status_code=400,
            detail="Username must contain at least 3 characters."
        )

    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid email address."
        )

    if len(password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Password must contain at least 8 characters."
        )

    hashed_password = password_hash.hash(password)

    try:
        cursor = db.execute(
            """
            INSERT INTO users
            (username, email, password_hash, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (
                username,
                email,
                hashed_password,
                datetime.now(timezone.utc).isoformat()
            )
        )
        db.commit()
        user_id = cursor.lastrowid

        return {
            "message": "Account created successfully!",
            "user": {
                "id": user_id,
                "username": username,
                "email": email
            }
        }

    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists."
        )


@app.post("/profile")
def save_student_profile(
    profile: StudentProfileRequest,
    db: sqlite3.Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    career = db.execute(
        "SELECT id FROM careers WHERE id = ?",
        (profile.career_id,)
    ).fetchone()

    if not career:
        raise HTTPException(status_code=404, detail="Career not found")

    existing_profile = db.execute(
        "SELECT id FROM student_profiles WHERE user_id = ?",
        (current_user["id"],)
    ).fetchone()

    if existing_profile:
        db.execute("""
            UPDATE student_profiles
            SET education = ?, career_id = ?, experience_level = ?
            WHERE user_id = ?
        """, (
            profile.education,
            profile.career_id,
            profile.experience_level,
            current_user["id"]
        ))
    else:
        db.execute("""
            INSERT INTO student_profiles
            (user_id, education, career_id, experience_level, created_at)
            VALUES (?, ?, ?, ?, ?)
        """, (
            current_user["id"],
            profile.education,
            profile.career_id,
            profile.experience_level,
            datetime.now(timezone.utc).isoformat()
        ))

    db.commit()

    return {
        "message": "Student profile saved successfully"
    }
    
@app.get("/profile")
def get_student_profile(
    db: sqlite3.Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    profile = db.execute("""
        SELECT
            sp.id,
            sp.education,
            sp.career_id,
            c.career_name,
            sp.experience_level,
            sp.created_at
        FROM student_profiles sp
        LEFT JOIN careers c ON sp.career_id = c.id
        WHERE sp.user_id = ?
    """, (current_user["id"],)).fetchone()

    if not profile:
        return {
            "profile": None,
            "message": "Student profile not found"
        }

    return {
        "profile": dict(profile)
    }


@app.post("/profile/skills")
def save_student_skills(
    request: StudentSkillsRequest,
    db: sqlite3.Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    # Check student profile
    student = db.execute(
        "SELECT id FROM student_profiles WHERE user_id = ?",
        (current_user["id"],)
    ).fetchone()

    if not student:
        raise HTTPException(
            status_code=404,
            detail="Please create your profile first"
        )

    # Validate skill IDs
    for skill_id in request.skill_ids:
        skill = db.execute(
            "SELECT id FROM skills WHERE id = ?",
            (skill_id,)
        ).fetchone()

        if not skill:
            raise HTTPException(
                status_code=404,
                detail=f"Skill ID {skill_id} not found"
            )


@app.get("/profile/skills")
def get_student_skills(
    db: sqlite3.Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    profile = db.execute("""
        SELECT id
        FROM student_profiles
        WHERE user_id = ?
    """, (current_user["id"],)).fetchone()

    if not profile:
        raise HTTPException(
            status_code=404,
            detail="Student profile not found."
        )

    skills = db.execute("""
        SELECT s.id, s.skill_name
        FROM student_skills ss
        JOIN skills s ON ss.skill_id = s.id
        WHERE ss.student_id = ?
        ORDER BY s.id
    """, (profile["id"],)).fetchall()

    return {
        "skills": [dict(skill) for skill in skills]
    }

@app.post("/profile/skills/learn")
def mark_skill_learned(
    request: LearnSkillRequest,
    db: sqlite3.Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    # Get student profile
    profile = db.execute("""
        SELECT id, career_id
        FROM student_profiles
        WHERE user_id = ?
    """, (current_user["id"],)).fetchone()

    if not profile:
        raise HTTPException(
            status_code=404,
            detail="Student profile not found."
        )

    # Check whether skill exists
    skill = db.execute(
        "SELECT id FROM skills WHERE id = ?",
        (request.skill_id,)
    ).fetchone()

    if not skill:
        raise HTTPException(
            status_code=404,
            detail="Skill not found."
        )

    # Check whether skill is required for selected career
    required_skill = db.execute("""
        SELECT skill_id
        FROM career_required_skills
        WHERE career_id = ? AND skill_id = ?
    """, (
        profile["career_id"],
        request.skill_id
    )).fetchone()

    if not required_skill:
        raise HTTPException(
            status_code=400,
            detail="This skill is not required for your career."
        )

    # Save learned skill
    db.execute("""
        INSERT OR IGNORE INTO student_skills
        (student_id, skill_id)
        VALUES (?, ?)
    """, (
        profile["id"],
        request.skill_id
    ))

    db.commit()

    return {
        "message": "Skill marked as learned successfully!"
    }
    
@app.delete("/profile/skills/learn")
def unmark_skill_learned(
    request: LearnSkillRequest,
    db: sqlite3.Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    profile = db.execute("""
        SELECT id
        FROM student_profiles
        WHERE user_id = ?
    """, (current_user["id"],)).fetchone()

    if not profile:
        raise HTTPException(
            status_code=404,
            detail="Student profile not found."
        )

    db.execute("""
        DELETE FROM student_skills
        WHERE student_id = ? AND skill_id = ?
    """, (
        profile["id"],
        request.skill_id
    ))

    db.commit()

    return {
        "message": "Skill marked as not learned successfully!"
    }
# ================= CAREER SKILL GAP ANALYSIS =================

@app.get("/career/skill-gap")
def get_skill_gap(
    db: sqlite3.Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    # Get student's profile and career
    profile = db.execute("""
        SELECT id, career_id
        FROM student_profiles
        WHERE user_id = ?
    """, (current_user["id"],)).fetchone()

    if not profile:
        raise HTTPException(
            status_code=404,
            detail="Student profile not found."
        )

    if not profile["career_id"]:
        raise HTTPException(
            status_code=400,
            detail="Please select a career goal first."
        )

    # Get required skills and check student's skills
    rows = db.execute("""
        SELECT
            s.id AS skill_id,
            s.skill_name,
            CASE
                WHEN ss.skill_id IS NOT NULL THEN 1
                ELSE 0
            END AS is_learned
        FROM career_required_skills crs
        JOIN skills s
            ON crs.skill_id = s.id
        LEFT JOIN student_skills ss
            ON ss.skill_id = s.id
            AND ss.student_id = ?
        WHERE crs.career_id = ?
        ORDER BY s.id
    """, (
        profile["id"],
        profile["career_id"]
    )).fetchall()

    required_skills = [dict(row) for row in rows]

    total_required = len(required_skills)

    learned_count = sum(
        skill["is_learned"]
        for skill in required_skills
    )

    gap_count = total_required - learned_count

    progress = (
        round((learned_count / total_required) * 100, 2)
        if total_required > 0 else 0
    )

    return {
        "career_name": db.execute("""
            SELECT career_name
            FROM careers
            WHERE id = ?
        """, (profile["career_id"],)).fetchone()["career_name"],

        "required_skills": required_skills,
        "learned_count": learned_count,
        "gap_count": gap_count,
        "total_required": total_required,
        "progress_percentage": progress
    }
    

    
@app.post("/login")
def login(
    request: LoginRequest,
    db: sqlite3.Connection = Depends(get_db)
):
    email = request.email.strip().lower()

    user = db.execute(
        "SELECT * FROM users WHERE email = ?",
        (email,)
    ).fetchone()

    if user is None or not password_hash.verify(
        request.password,
        user["password_hash"]
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password."
        )

    secret_key = os.getenv("JWT_SECRET_KEY")

    if not secret_key:
        raise HTTPException(
            status_code=500,
            detail="JWT secret key is not configured."
        )

    token = jwt.encode(
        {
            "sub": str(user["id"]),
            "exp": datetime.now(timezone.utc) + timedelta(minutes=60)
        },
        secret_key,
        algorithm="HS256"
    )

    return {
        "message": "Login successful!",
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "username": user["username"],
            "email": user["email"]
        }
    }


@app.post("/conversations")
def create_conversation(
    current_user: dict = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db)
):
    now = datetime.now(timezone.utc).isoformat()

    cursor = db.execute(
        """
        INSERT INTO conversations
        (user_id, title, created_at, updated_at)
        VALUES (?, ?, ?, ?)
        """,
        (
            current_user["id"],
            "New Chat",
            now,
            now
        )
    )

    db.commit()

    return {
        "message": "Conversation created successfully!",
        "conversation": {
            "id": cursor.lastrowid,
            "title": "New Chat",
            "created_at": now
        }
    }
    
@app.get("/conversations")
def get_conversations(
    current_user: dict = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db)
    ):
        conversations = db.execute(
            """
            SELECT id, title, created_at, updated_at
            FROM conversations
            WHERE user_id = ?
            ORDER BY updated_at DESC
            """,
            (current_user["id"],)
        ).fetchall()

        return {
            "conversations": [dict(row) for row in conversations]
        }

@app.post("/chat")
def chat(
    request: ChatRequest,
    current_user: dict = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db)
):
    question = request.question.strip()
    conversation_id = request.conversation_id

    if not question:
        raise HTTPException(
            status_code=400,
            detail="Question cannot be empty."
        )

    # Check conversation ID
    if conversation_id is None:
        raise HTTPException(
            status_code=400,
            detail="Conversation ID is required."
        )

    # Verify conversation belongs to current user
    conversation = db.execute(
        """
        SELECT id FROM conversations
        WHERE id = ? AND user_id = ?
        """,
        (conversation_id, current_user["id"])
    ).fetchone()

    if conversation is None:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found."
        )

    # Fetch history from the current conversation only
    history_rows = db.execute(
        """
        SELECT role, content AS text
        FROM messages
        WHERE user_id = ? AND conversation_id = ?
        ORDER BY id DESC
        LIMIT 10
        """,
        (current_user["id"], conversation_id)
    ).fetchall()

    history = [
        dict(row)
        for row in reversed(history_rows)
    ]

    try:
        answer = ask_ai(question, history)
        print("AI Answer:", answer)

        now = datetime.now(timezone.utc).isoformat()

        # Save user question and AI answer
        db.executemany(
            """
            INSERT INTO messages
            (user_id, conversation_id, role, content, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            [
                (
                    current_user["id"],
                    conversation_id,
                    "user",
                    question,
                    now
                ),
                (
                    current_user["id"],
                    conversation_id,
                    "assistant",
                    answer,
                    now
                )
            ]
        )

       # Update conversation title and activity time
        title = question[:40]

        db.execute(
            """
            UPDATE conversations
            SET
                title = CASE
                    WHEN title = 'New Chat' THEN ?
                    ELSE title
                END,
                updated_at = ?
            WHERE id = ? AND user_id = ?
            """,
            (
                title,
                now,
                conversation_id,
                current_user["id"]
            )
        )

        db.commit()

        return {"answer": answer}

    except Exception as e:
        db.rollback()
        print("AI ERROR:", repr(e))

        raise HTTPException(
            status_code=500,
            detail="AI service is temporarily unavailable."
        )
@app.get("/chat/history")
def get_chat_history(
    conversation_id: int,
    limit: int = 50,
    current_user: dict = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db)
):
    conversation = db.execute(
        """
        SELECT id FROM conversations
        WHERE id = ? AND user_id = ?
        """,
        (conversation_id, current_user["id"])
    ).fetchone()

    if conversation is None:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found."
        )

    rows = db.execute(
        """
        SELECT id, role, content, created_at
        FROM messages
        WHERE user_id = ? AND conversation_id = ?
        ORDER BY id ASC
        LIMIT ?
        """,
        (current_user["id"], conversation_id, limit)
    ).fetchall()

    return {"history": [dict(row) for row in rows]}

@app.delete("/chat/history")
def clear_chat_history(
    current_user: dict = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db)
):
    db.execute(
        "DELETE FROM messages WHERE user_id = ?",
        (current_user["id"],)
    )
    db.commit()

    return {"message": "Chat history cleared successfully."}

@app.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: int,
    current_user: dict = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db)
):
    conversation = db.execute(
        """
        SELECT id FROM conversations
        WHERE id = ? AND user_id = ?
        """,
        (conversation_id, current_user["id"])
    ).fetchone()

    if conversation is None:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found."
        )

    db.execute(
        """
        DELETE FROM conversations
        WHERE id = ? AND user_id = ?
        """,
        (conversation_id, current_user["id"])
    )

    db.commit()

    return {
        "message": "Conversation deleted successfully!"
    }
    
# --- SQL Practice API ---

@app.post("/sql-practice/execute")
def execute_sql_practice(
    request: SQLPracticeRequest,
    current_user: dict = Depends(get_current_user)
):

    query = request.query.strip()

    # Allow only SELECT queries
    if not query.upper().startswith("SELECT"):
        raise HTTPException(
            status_code=400,
            detail="Only SELECT queries are allowed."
        )

    # Prevent multiple SQL statements
    if ";" in query.rstrip(";"):
        raise HTTPException(
            status_code=400,
            detail="Multiple SQL statements are not allowed."
        )

    try:
        db = sqlite3.connect(
            f"file:{SQL_PRACTICE_DATABASE}?mode=ro",
            uri=True
        )

        db.execute("PRAGMA query_only = ON")

        cursor = db.execute(query)

        columns = [col[0] for col in cursor.description]
        rows = cursor.fetchmany(100)

        result = [
            dict(zip(columns, row))
            for row in rows
        ]

        db.close()

        return {
            "success": True,
            "columns": columns,
            "rows": result,
            "message": "Query executed successfully!"
        }

    except sqlite3.Error as e:

        return {
            "success": False,
            "error": str(e)
        }
        
 # --- SQL Exercise Evaluation API ---
  
@app.post("/sql-practice/check")
def check_sql_exercise(
    request: SQLExerciseCheckRequest,
    current_user: dict = Depends(get_current_user)
):
   

    exercise_id = request.exercise_id

    if exercise_id not in SQL_EXERCISES:
        raise HTTPException(
            status_code=404,
            detail="Exercise not found."
        )

    query = request.query.strip()

    if not query.upper().startswith("SELECT"):
        raise HTTPException(
            status_code=400,
            detail="Only SELECT queries are allowed."
        )

    if ";" in query.rstrip(";"):
        raise HTTPException(
            status_code=400,
            detail="Multiple SQL statements are not allowed."
        )

    try:
        with sqlite3.connect(
            f"file:{SQL_PRACTICE_DATABASE}?mode=ro",
            uri=True
        ) as db:

            db.execute("PRAGMA query_only = ON")

            user_cursor = db.execute(query)
            user_columns = [col[0] for col in user_cursor.description]
            user_rows = user_cursor.fetchall()

            expected_cursor = db.execute(SQL_EXERCISES[exercise_id])
            expected_columns = [
                col[0] for col in expected_cursor.description
            ]
            expected_rows = expected_cursor.fetchall()

            is_correct = (
                user_columns == expected_columns
                and user_rows == expected_rows
            )
                    # Save completed exercise progress
        if is_correct:

            with sqlite3.connect(DATABASE) as progress_db:

                progress_db.execute("""
                    INSERT OR IGNORE INTO sql_exercise_progress
                    (user_id, exercise_id, is_completed, completed_at)
                    VALUES (?, ?, 1, CURRENT_TIMESTAMP)
                """, (
                    current_user["id"],
                    exercise_id
                ))

        return {
            "success": True,
            "correct": is_correct,
            "message": (
                "Correct Answer!"
                if is_correct
                else "Incorrect Answer. Try Again!"
            )
        }

    except sqlite3.Error as e:
        return {
            "success": False,
            "error": str(e)
        }

# --- SQL Exercise Progress API ---

@app.get("/sql-practice/progress")
def get_sql_progress(
    current_user: dict = Depends(get_current_user)
):

    with sqlite3.connect(DATABASE) as db:

        cursor = db.execute("""
            SELECT exercise_id, is_completed, completed_at
            FROM sql_exercise_progress
            WHERE user_id = ?
        """, (current_user["id"],))

        progress = cursor.fetchall()

    return {
        "success": True,
        "completed_exercises": [
            {
                "exercise_id": row[0],
                "is_completed": row[1],
                "completed_at": row[2]
            }
            for row in progress
        ]
    }
   