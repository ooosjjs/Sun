const express = require('express');
const axios = require('axios');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const NodeCache = require('node-cache');

const app = express();

// --- BẢO MẬT & TỐI ƯU (Max Ping Architecture) ---
app.use(helmet()); // Bảo mật HTTP Headers
app.use(cors()); // Cho phép gọi API từ mọi domain
app.use(compression()); // Nén GZIP cho response siêu nhanh

// Khởi tạo Cache (Lưu dữ liệu 5 giây để tránh bị block API nguồn)
const apiCache = new NodeCache({ stdTTL: 5, checkperiod: 6 });
const HISTORY_API_URL = 'https://markers-amenities-vertex-gratuit.trycloudflare.com/api/tx';

// --- LÕI AI & THUẬT TOÁN PHÂN TÍCH ---
class AIEngine {
    constructor(historyData) {
        this.data = Array.isArray(historyData) ? historyData : [historyData];
        // Giả sử mảng data được sắp xếp từ mới nhất đến cũ nhất
        this.results = this.data.map(item => item.ket_qua ? item.ket_qua.toLowerCase() : '');
    }

    // 1. Phân tích chuỗi Markov (Xác suất chuyển đổi trạng thái)
    analyzeMarkov() {
        if (this.results.length < 10) return 50; // Trả về 50% nếu thiếu data
        let taiToTai = 0, taiToXiu = 0, xiuToXiu = 0, xiuToTai = 0;
        let totalTai = 0, totalXiu = 0;

        for (let i = 0; i < this.results.length - 1; i++) {
            const current = this.results[i + 1]; // Quá khứ
            const next = this.results[i];        // Tương lai gần hơn (tiếp theo)

            if (current === 'tài') {
                totalTai++;
                next === 'tài' ? taiToTai++ : taiToXiu++;
            } else if (current === 'xỉu') {
                totalXiu++;
                next === 'xỉu' ? xiuToXiu++ : xiuToTai++;
            }
        }

        const lastResult = this.results[0];
        if (lastResult === 'tài') {
            return totalTai > 0 ? (taiToTai / totalTai) * 100 : 50; // % Tài tiếp tục ra
        } else {
            return totalXiu > 0 ? (xiuToTai / totalXiu) * 100 : 50; // % Xỉu chuyển thành Tài
        }
    }

    // 2. Nhận diện Mẫu (Pattern Recognition) - Bắt Cầu Bệt / Cầu 1-1
    detectPatterns() {
        const recent = this.results.slice(0, 5); // Xem 5 phiên gần nhất
        let isBetTai = recent.every(r => r === 'tài');
        let isBetXiu = recent.every(r => r === 'xỉu');
        let isCau1_1 = (recent[0] !== recent[1] && recent[1] !== recent[2] && recent[2] !== recent[3]);

        return { isBetTai, isBetXiu, isCau1_1 };
    }

    // 3. Tổng hợp Trọng số (Heuristic Weights)
    generatePrediction() {
        if (this.data.length === 0) return null;
        
        const latestSession = this.data[0];
        const nextSessionId = (latestSession.phien || 0) + 1;
        
        let baseTaiPercent = 50; // Khởi điểm 50-50

        // Chạy các Layer phân tích
        const markovProb = this.analyzeMarkov();
        const patterns = this.detectPatterns();

        // Kết hợp thuật toán (AI Weighting)
        baseTaiPercent = (baseTaiPercent * 0.4) + (markovProb * 0.6);

        // Can thiệp bởi Nhận diện Mẫu (Bẻ cầu hoặc theo cầu)
        let patternLog = "Đang tích lũy dữ liệu, xu hướng dao động.";
        if (patterns.isBetTai) {
            baseTaiPercent -= 15; // Cầu bệt dài thường có tỷ lệ gãy (bẻ cầu)
            patternLog = "Phát hiện Cầu Bệt Tài dài. AI dự đoán tỷ lệ gãy cầu cao.";
        } else if (patterns.isBetXiu) {
            baseTaiPercent += 15;
            patternLog = "Phát hiện Cầu Bệt Xỉu dài. AI dự đoán tỷ lệ hồi Tài cao.";
        } else if (patterns.isCau1_1) {
            baseTaiPercent = this.results[0] === 'tài' ? 35 : 65; // Đảo ngược kết quả trước đó
            patternLog = "Phát hiện Cầu 1-1 (Ping Pong). AI ưu tiên đánh ngược phiên trước.";
        }

        // Đảm bảo % nằm trong vùng thực tế
        baseTaiPercent = Math.max(25, Math.min(75, baseTaiPercent));
        let xiuPercent = 100 - baseTaiPercent;

        const finalPrediction = baseTaiPercent > 50 ? 'Tài' : 'Xỉu';
        const confidence = Math.max(baseTaiPercent, xiuPercent);

        return {
            thong_tin_phien: {
                phien_du_doan: nextSessionId,
                thoi_gian_tao: new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
            },
            ket_qua: {
                du_doan_chinh: finalPrediction,
                chi_so_niem_tin: `${confidence.toFixed(2)}%`
            },
            chi_tiet_ti_le: {
                tai: `${baseTaiPercent.toFixed(2)}%`,
                xiu: `${xiuPercent.toFixed(2)}%`
            },
            ai_insights: {
                mo_hinh_ap_dung: "Markov Chain, Pattern Recognition & Heuristic Evaluation",
                phan_tich_cau: patternLog,
                thong_ke_nguon: `Phân tích dựa trên tập mẫu ${this.data.length} phiên lịch sử.`
            }
        };
    }
}

// --- ENDPOINT API ---
app.get('/api/vip-predict', async (req, res) => {
    try {
        let historyData = apiCache.get("history_data");

        // Nếu không có cache, tiến hành fetch từ API gốc
        if (!historyData) {
            const response = await axios.get(HISTORY_API_URL, { timeout: 5000 });
            historyData = response.data;
            apiCache.set("history_data", historyData); // Lưu vào RAM 5 giây
        }

        // Đẩy data vào AI Engine
        const engine = new AIEngine(historyData);
        const prediction = engine.generatePrediction();

        if (!prediction) {
            return res.status(400).json({ error: "Không thể trích xuất dữ liệu lịch sử." });
        }

        res.json({
            status: 200,
            message: "Success",
            data: prediction
        });

    } catch (error) {
        console.error("[ERROR] API Gọi lỗi:", error.message);
        res.status(502).json({ 
            status: 502, 
            error: "Bad Gateway - Link API lịch sử không phản hồi hoặc quá tải." 
        });
    }
});

// Chống lỗi crash ứng dụng (Uncaught Exceptions)
process.on('uncaughtException', (err) => {
    console.error('Unhandled Exception:', err);
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
    console.log(`🚀 [MAX PING] AI Prediction API Engine đang rền vang tại cổng ${PORT}`);
    console.log(`🛡️  Hệ thống bảo mật, GZIP Compression và Caching đã kích hoạt!`);
});
  
