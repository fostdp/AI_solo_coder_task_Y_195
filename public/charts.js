class SizeDistributionChart {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.data = [];
        this.targetSize = null;
        this.animationProgress = 0;
    }

    setData(bins, targetSize = null) {
        this.data = bins || [];
        this.targetSize = targetSize;
        this.animationProgress = 0;
        this.animate();
    }

    animate() {
        if (this.animationProgress < 1) {
            this.animationProgress += 0.05;
            this.draw();
            requestAnimationFrame(() => this.animate());
        } else {
            this.draw();
        }
    }

    draw() {
        const ctx = this.ctx;
        const canvas = this.canvas;
        const padding = { top: 30, right: 20, bottom: 50, left: 60 };
        const chartWidth = canvas.width - padding.left - padding.right;
        const chartHeight = canvas.height - padding.top - padding.bottom;
        
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        this.drawBackground(ctx, padding, chartWidth, chartHeight);
        
        if (this.data.length === 0) {
            ctx.fillStyle = 'rgba(150, 150, 150, 0.6)';
            ctx.font = '14px "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('暂无数据，保存快照以生成分布', canvas.width / 2, canvas.height / 2);
            return;
        }
        
        const maxCount = Math.max(...this.data.map(b => b.count), 1);
        const barWidth = (chartWidth / this.data.length) * 0.85;
        const gap = (chartWidth / this.data.length) * 0.15;
        
        ctx.fillStyle = 'rgba(255, 150, 220, 0.15)';
        ctx.strokeStyle = 'rgba(255, 150, 220, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        this.data.forEach((bin, i) => {
            const x = padding.left + i * (barWidth + gap) + barWidth / 2;
            const barHeight = (bin.count / maxCount) * chartHeight * this.animationProgress;
            const y = padding.top + chartHeight - barHeight;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();
        
        this.data.forEach((bin, i) => {
            const x = padding.left + i * (barWidth + gap);
            const barHeight = (bin.count / maxCount) * chartHeight * this.animationProgress;
            const y = padding.top + chartHeight - barHeight;
            
            const gradient = ctx.createLinearGradient(x, y, x, padding.top + chartHeight);
            gradient.addColorStop(0, 'rgba(255, 120, 200, 0.9)');
            gradient.addColorStop(1, 'rgba(255, 80, 180, 0.5)');
            
            ctx.fillStyle = gradient;
            ctx.fillRect(x, y, barWidth, barHeight);
            
            ctx.strokeStyle = 'rgba(255, 200, 230, 0.8)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x, y, barWidth, barHeight);
            
            if (bin.count > 0) {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
                ctx.font = '10px "Segoe UI", sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(bin.count, x + barWidth / 2, y - 5);
            }
            
            ctx.fillStyle = 'rgba(200, 200, 200, 0.7)';
            ctx.font = '9px "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(bin.mid.toFixed(0), x + barWidth / 2, padding.top + chartHeight + 15);
        });
        
        if (this.targetSize != null) {
            const min = this.data[0].min;
            const max = this.data[this.data.length - 1].max;
            const targetX = padding.left + ((this.targetSize - min) / (max - min)) * chartWidth;
            
            ctx.strokeStyle = 'rgba(100, 255, 150, 0.9)';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 3]);
            ctx.beginPath();
            ctx.moveTo(targetX, padding.top);
            ctx.lineTo(targetX, padding.top + chartHeight);
            ctx.stroke();
            ctx.setLineDash([]);
            
            ctx.fillStyle = 'rgba(100, 255, 150, 0.9)';
            ctx.font = 'bold 10px "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`目标: ${this.targetSize.toFixed(0)}μm`, targetX, padding.top - 5);
        }
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.font = 'bold 14px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('液滴尺寸分布', canvas.width / 2, 18);
        
        ctx.fillStyle = 'rgba(200, 200, 200, 0.7)';
        ctx.font = '11px "Segoe UI", sans-serif';
        ctx.fillText('液滴尺寸 (μm)', canvas.width / 2, canvas.height - 8);
        
        ctx.save();
        ctx.translate(15, canvas.height / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = 'rgba(200, 200, 200, 0.7)';
        ctx.font = '11px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('频数', 0, 0);
        ctx.restore();
        
        this.drawGrid(ctx, padding, chartWidth, chartHeight, maxCount);
    }

    drawBackground(ctx, padding, chartWidth, chartHeight) {
        const gradient = ctx.createLinearGradient(0, padding.top, 0, padding.top + chartHeight);
        gradient.addColorStop(0, 'rgba(0, 212, 255, 0.03)');
        gradient.addColorStop(1, 'rgba(0, 212, 255, 0.08)');
        ctx.fillStyle = gradient;
        ctx.fillRect(padding.left, padding.top, chartWidth, chartHeight);
        
        ctx.strokeStyle = 'rgba(0, 212, 255, 0.3)';
        ctx.lineWidth = 2;
        ctx.strokeRect(padding.left, padding.top, chartWidth, chartHeight);
    }

    drawGrid(ctx, padding, chartWidth, chartHeight, maxCount) {
        const gridLines = 5;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        
        for (let i = 1; i <= gridLines; i++) {
            const y = padding.top + (chartHeight / gridLines) * i;
            ctx.beginPath();
            ctx.moveTo(padding.left, y);
            ctx.lineTo(padding.left + chartWidth, y);
            ctx.stroke();
            
            const value = (maxCount * (1 - i / gridLines)).toFixed(0);
            ctx.fillStyle = 'rgba(200, 200, 200, 0.6)';
            ctx.font = '10px "Segoe UI", sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText(value, padding.left - 8, y + 3);
        }
    }
}

class FrequencyCurveChart {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.data = [];
        this.animationProgress = 0;
        this.hoveredPoint = null;
        this.setupMouseEvents();
    }

    setData(data) {
        this.data = data || [];
        this.animationProgress = 0;
        this.animate();
    }

    animate() {
        if (this.animationProgress < 1) {
            this.animationProgress += 0.05;
            this.draw();
            requestAnimationFrame(() => this.animate());
        } else {
            this.draw();
        }
    }

    setupMouseEvents() {
        this.canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;
            this.hoveredPoint = this.findNearestPoint(mouseX, mouseY);
            this.draw();
        });
        
        this.canvas.addEventListener('mouseleave', () => {
            this.hoveredPoint = null;
            this.draw();
        });
    }

    findNearestPoint(mouseX, mouseY) {
        if (this.data.length < 2) return null;
        
        const padding = { top: 30, right: 20, bottom: 50, left: 60 };
        const chartWidth = this.canvas.width - padding.left - padding.right;
        const chartHeight = this.canvas.height - padding.top - padding.bottom;
        
        const maxX = Math.max(...this.data.map(d => d.x), 1);
        const maxY = Math.max(...this.data.map(d => d.y), 1);
        
        let nearest = null;
        let minDist = Infinity;
        
        this.data.forEach((point, i) => {
            const px = padding.left + (point.x / maxX) * chartWidth;
            const py = padding.top + chartHeight - (point.y / maxY) * chartHeight;
            const dist = Math.sqrt((mouseX - px) ** 2 + (mouseY - py) ** 2);
            
            if (dist < 15 && dist < minDist) {
                minDist = dist;
                nearest = { index: i, point, px, py };
            }
        });
        
        return nearest;
    }

    draw() {
        const ctx = this.ctx;
        const canvas = this.canvas;
        const padding = { top: 30, right: 20, bottom: 50, left: 60 };
        const chartWidth = canvas.width - padding.left - padding.right;
        const chartHeight = canvas.height - padding.top - padding.bottom;
        
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        this.drawBackground(ctx, padding, chartWidth, chartHeight);
        
        if (this.data.length < 2) {
            ctx.fillStyle = 'rgba(150, 150, 150, 0.6)';
            ctx.font = '14px "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('连续调节流量滑块生成频率曲线', canvas.width / 2, canvas.height / 2);
            return;
        }
        
        const maxX = Math.max(...this.data.map(d => d.x), 1);
        const maxY = Math.max(...this.data.map(d => d.y), 1);
        
        const gradient = ctx.createLinearGradient(0, padding.top, 0, padding.top + chartHeight);
        gradient.addColorStop(0, 'rgba(100, 255, 150, 0.2)');
        gradient.addColorStop(1, 'rgba(100, 255, 150, 0)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.moveTo(padding.left, padding.top + chartHeight);
        
        for (let i = 0; i < this.data.length; i++) {
            const progress = Math.min(1, this.animationProgress * (this.data.length / (i + 1)));
            const px = padding.left + (this.data[i].x / maxX) * chartWidth;
            const py = padding.top + chartHeight - (this.data[i].y / maxY) * chartHeight * progress;
            ctx.lineTo(px, py);
        }
        ctx.lineTo(padding.left + chartWidth, padding.top + chartHeight);
        ctx.closePath();
        ctx.fill();
        
        ctx.strokeStyle = 'rgba(100, 255, 150, 0.9)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        
        for (let i = 0; i < this.data.length; i++) {
            const progress = Math.min(1, this.animationProgress * (this.data.length / (i + 1)));
            const px = padding.left + (this.data[i].x / maxX) * chartWidth;
            const py = padding.top + chartHeight - (this.data[i].y / maxY) * chartHeight * progress;
            
            if (i === 0) ctx.moveTo(px, py);
            else {
                const prevX = padding.left + (this.data[i - 1].x / maxX) * chartWidth;
                const prevProgress = Math.min(1, this.animationProgress * (this.data.length / i));
                const prevY = padding.top + chartHeight - (this.data[i - 1].y / maxY) * chartHeight * prevProgress;
                
                const cpx = (prevX + px) / 2;
                ctx.bezierCurveTo(cpx, prevY, cpx, py, px, py);
            }
        }
        ctx.stroke();
        
        this.data.forEach((point, i) => {
            const progress = Math.min(1, this.animationProgress * (this.data.length / (i + 1)));
            const px = padding.left + (point.x / maxX) * chartWidth;
            const py = padding.top + chartHeight - (point.y / maxY) * chartHeight * progress;
            
            const isHovered = this.hoveredPoint && this.hoveredPoint.index === i;
            const radius = isHovered ? 7 : 4;
            
            const gradient = ctx.createRadialGradient(px, py, 0, px, py, radius);
            gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
            gradient.addColorStop(0.5, 'rgba(100, 255, 150, 0.9)');
            gradient.addColorStop(1, 'rgba(100, 255, 150, 0.5)');
            
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(px, py, radius, 0, Math.PI * 2);
            ctx.fill();
            
            if (isHovered) {
                const tooltipX = px + 15;
                const tooltipY = py - 35;
                ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
                ctx.strokeStyle = 'rgba(100, 255, 150, 0.8)';
                ctx.lineWidth = 1;
                
                const tooltipText = [`流量: ${point.x.toFixed(0)} μL/min`, `频率: ${point.y.toFixed(1)} Hz`];
                const tooltipWidth = 130;
                const tooltipHeight = 35;
                
                ctx.beginPath();
                ctx.roundRect(tooltipX, tooltipY, tooltipWidth, tooltipHeight, 5);
                ctx.fill();
                ctx.stroke();
                
                ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
                ctx.font = '11px "Segoe UI", sans-serif';
                ctx.textAlign = 'left';
                ctx.fillText(tooltipText[0], tooltipX + 8, tooltipY + 14);
                ctx.fillText(tooltipText[1], tooltipX + 8, tooltipY + 28);
            }
        });
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.font = 'bold 14px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('频率-流量曲线', canvas.width / 2, 18);
        
        ctx.fillStyle = 'rgba(200, 200, 200, 0.7)';
        ctx.font = '11px "Segoe UI", sans-serif';
        ctx.fillText('连续相流量 (μL/min)', canvas.width / 2, canvas.height - 8);
        
        ctx.save();
        ctx.translate(15, canvas.height / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = 'rgba(200, 200, 200, 0.7)';
        ctx.font = '11px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('生成频率 (Hz)', 0, 0);
        ctx.restore();
        
        this.drawGrid(ctx, padding, chartWidth, chartHeight, maxX, maxY);
        
        if (this.data.length >= 2) {
            const current = this.data[this.data.length - 1];
            const trend = this.data.length >= 2 ? 
                ((current.y - this.data[0].y) / this.data[0].y * 100) : 0;
            const trendText = trend > 0 ? `↑ +${trend.toFixed(1)}%` : `↓ ${trend.toFixed(1)}%`;
            const trendColor = trend > 0 ? 'rgba(100, 255, 150, 0.9)' : 'rgba(255, 100, 100, 0.9)';
            
            ctx.fillStyle = trendColor;
            ctx.font = 'bold 12px "Segoe UI", sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText(`趋势: ${trendText}`, padding.left + chartWidth, padding.top - 5);
        }
    }

    drawBackground(ctx, padding, chartWidth, chartHeight) {
        const gradient = ctx.createLinearGradient(0, padding.top, 0, padding.top + chartHeight);
        gradient.addColorStop(0, 'rgba(100, 255, 150, 0.03)');
        gradient.addColorStop(1, 'rgba(100, 255, 150, 0.08)');
        ctx.fillStyle = gradient;
        ctx.fillRect(padding.left, padding.top, chartWidth, chartHeight);
        
        ctx.strokeStyle = 'rgba(100, 255, 150, 0.3)';
        ctx.lineWidth = 2;
        ctx.strokeRect(padding.left, padding.top, chartWidth, chartHeight);
    }

    drawGrid(ctx, padding, chartWidth, chartHeight, maxX, maxY) {
        const gridLines = 5;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        
        for (let i = 1; i <= gridLines; i++) {
            const y = padding.top + (chartHeight / gridLines) * i;
            ctx.beginPath();
            ctx.moveTo(padding.left, y);
            ctx.lineTo(padding.left + chartWidth, y);
            ctx.stroke();
            
            const yValue = (maxY * (1 - i / gridLines)).toFixed(1);
            ctx.fillStyle = 'rgba(200, 200, 200, 0.6)';
            ctx.font = '10px "Segoe UI", sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText(yValue, padding.left - 8, y + 3);
        }
        
        for (let i = 1; i <= gridLines; i++) {
            const x = padding.left + (chartWidth / gridLines) * i;
            ctx.beginPath();
            ctx.moveTo(x, padding.top);
            ctx.lineTo(x, padding.top + chartHeight);
            ctx.stroke();
            
            const xValue = (maxX * (i / gridLines)).toFixed(0);
            ctx.fillStyle = 'rgba(200, 200, 200, 0.6)';
            ctx.font = '10px "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(xValue, x, padding.top + chartHeight + 15);
        }
    }
}

class RecommendationPanel {
    constructor() {
        this.container = document.getElementById('recommendationPanel');
        this.isLoading = false;
    }

    async getRecommendation(targetSize, targetCv, preferredRegime) {
        this.setLoading(true);
        try {
            const response = await fetch('/api/recommendation', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    target_size: targetSize,
                    target_cv: targetCv,
                    preferred_regime: preferredRegime
                })
            });
            
            const data = await response.json();
            this.render(data);
        } catch (error) {
            this.renderError(error.message);
        } finally {
            this.setLoading(false);
        }
    }

    setLoading(loading) {
        this.isLoading = loading;
        if (this.container) {
            if (loading) {
                this.container.innerHTML = `
                    <div class="loading-spinner">
                        <div class="spinner"></div>
                        <p>正在搜索最优参数...</p>
                    </div>
                `;
            }
        }
    }

    render(data) {
        if (!this.container) return;
        
        if (!data.recommendations || data.recommendations.length === 0) {
            this.container.innerHTML = `
                <div class="recommendation-empty">
                    <p class="warning">⚠️ ${data.explanation.summary}</p>
                    <div class="tips">
                        ${data.explanation.tips.map(t => `<p>• ${t}</p>`).join('')}
                    </div>
                </div>
            `;
            return;
        }
        
        const regimeLabels = { dripping: '滴流', jetting: '喷射流', threading: '串流' };
        const regimeColors = { dripping: '#64ff96', jetting: '#ffc832', threading: '#ff6b9d' };
        
        const target = data.target;
        const best = data.recommendations[0];
        
        this.container.innerHTML = `
            <div class="recommendation-header">
                <h4>工艺参数推荐</h4>
                <div class="target-info">
                    <span>目标尺寸: ${target.target_size}μm</span>
                    <span>目标CV: ≤${target.target_cv}%</span>
                    <span>流型: ${regimeLabels[target.preferred_regime]}</span>
                </div>
            </div>
            
            <div class="explanation">
                <p class="summary">${data.explanation.summary}</p>
                <div class="tips">
                    ${data.explanation.tips.map(t => `<p>💡 ${t}</p>`).join('')}
                </div>
            </div>
            
            <div class="recommendation-list">
                ${data.recommendations.map((rec, i) => `
                    <div class="recommendation-card ${i === 0 ? 'best' : ''}" onclick="applyRecommendation(${i})">
                        <div class="card-header">
                            <span class="rank">${i === 0 ? '🏆 最佳' : `#${i + 1}`}</span>
                            <span class="regime" style="color: ${regimeColors[rec.predicted.flow_regime]}">
                                ${regimeLabels[rec.predicted.flow_regime]}
                            </span>
                            <span class="score">匹配度: ${((1 - rec.scores.total_score) * 100).toFixed(0)}%</span>
                        </div>
                        
                        <div class="params-grid">
                            <div class="param-item">
                                <label>连续相流量</label>
                                <value>${rec.params.continuous_flow_rate} μL/min</value>
                            </div>
                            <div class="param-item">
                                <label>分散相流量</label>
                                <value>${rec.params.dispersed_flow_rate} μL/min</value>
                            </div>
                            <div class="param-item">
                                <label>分散相粘度</label>
                                <value>${rec.params.dispersed_viscosity} cP</value>
                            </div>
                            <div class="param-item">
                                <label>界面张力</label>
                                <value>${rec.params.interfacial_tension} mN/m</value>
                            </div>
                        </div>
                        
                        <div class="predicted-results">
                            <div class="result-item">
                                <label>预测尺寸</label>
                                <value class="${Math.abs(rec.predicted.droplet_size - target.target_size) / target.target_size < 0.1 ? 'good' : 'warn'}">
                                    ${rec.predicted.droplet_size.toFixed(1)} μm
                                    <small>(${((rec.predicted.droplet_size - target.target_size) / target.target_size * 100).toFixed(1)}%)</small>
                                </value>
                            </div>
                            <div class="result-item">
                                <label>预测频率</label>
                                <value>${rec.predicted.generation_frequency.toFixed(1)} Hz</value>
                            </div>
                            <div class="result-item">
                                <label>预测CV</label>
                                <value class="${rec.predicted.size_cv <= target.target_cv ? 'good' : 'warn'}">
                                    ${rec.predicted.size_cv.toFixed(1)}%
                                </value>
                            </div>
                            <div class="result-item">
                                <label>无量纲数</label>
                                <value class="dimensionless">
                                    Ca=${rec.predicted.Ca.toFixed(3)} 
                                    We=${rec.predicted.We.toFixed(2)} 
                                    λ=${rec.predicted.lambda.toFixed(1)}
                                </value>
                            </div>
                        </div>
                        
                        ${i === 0 ? '<button class="apply-btn">应用此参数</button>' : ''}
                    </div>
                `).join('')}
            </div>
        `;
        
        window.recommendationData = data;
    }

    renderError(error) {
        if (this.container) {
            this.container.innerHTML = `
                <div class="recommendation-error">
                    <p class="error">❌ 获取推荐失败: ${error}</p>
                    <button onclick="refreshRecommendation()">重试</button>
                </div>
            `;
        }
    }
}
