class DropletSimulation {
    constructor() {
        this.canvas = document.getElementById('simulationCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        this.isRunning = false;
        this.simulationTime = 0;
        this.lastFrameTime = 0;
        
        this.params = {
            continuous_flow_rate: 20,
            dispersed_flow_rate: 5,
            continuous_viscosity: 1.0,
            dispersed_viscosity: 5.0,
            interfacial_tension: 20.0,
            channel_width: 100,
            orifice_width: 50
        };
        
        this.dynamics = new DropletDynamics(this.params);
        
        this.currentParamsId = null;
        
        this.droplets = [];
        this.dropletCount = 0;
        this.lastDropletTime = 0;
        
        this.growingDroplet = null;
        
        this.channelConfig = {
            x: 50,
            y: 200,
            width: 700,
            height: 120
        };
        
        this.orificeConfig = {
            x: 250,
            width: 60,
            height: 80
        };
        
        this.orificeConfig.y = this.channelConfig.y + (this.channelConfig.height - this.orificeConfig.height) / 2;
        
        this.interfaceTracker = new InterfaceTracker(
            this.orificeConfig.x,
            this.orificeConfig.y + this.orificeConfig.height - 20,
            this.params.orifice_width
        );
        
        this.continuousFlowParticles = [];
        this.dispersedFlowParticles = [];
        this.jetParticles = [];
        this.dropletTrails = new Map();
        this.dropletGenerationHistory = [];
        this.frequencyCurveData = [];
        this.lastFlowRateRecorded = null;
        
        this.sizeChart = new SizeDistributionChart('sizeDistributionCanvas');
        this.frequencyChart = new FrequencyCurveChart('frequencyCurveCanvas');
        this.recommendationPanel = new RecommendationPanel();
        
        this.initFlowParticles();
        this.setupEventListeners();
        this.loadSnapshots();
        this.loadStatistics();
        this.draw();
    }
    
    initFlowParticles() {
        for (let i = 0; i < 30; i++) {
            this.continuousFlowParticles.push({
                x: Math.random() * this.channelConfig.width + this.channelConfig.x,
                y: this.channelConfig.y + 20 + Math.random() * 30,
                speed: 0.5 + Math.random() * 0.5
            });
            this.continuousFlowParticles.push({
                x: Math.random() * this.channelConfig.width + this.channelConfig.x,
                y: this.channelConfig.y + this.channelConfig.height - 50 + Math.random() * 30,
                speed: 0.5 + Math.random() * 0.5
            });
        }
        
        for (let i = 0; i < 20; i++) {
            this.dispersedFlowParticles.push({
                x: this.orificeConfig.x - 20 + Math.random() * 30,
                y: 50 + Math.random() * 100,
                speed: 0.3 + Math.random() * 0.3
            });
        }
    }
    
    setupEventListeners() {
        const sliderIds = [
            'continuousFlow', 'dispersedFlow',
            'continuousViscosity', 'dispersedViscosity',
            'interfacialTension', 'channelWidth', 'orificeWidth'
        ];
        
        sliderIds.forEach(id => {
            const slider = document.getElementById(id);
            const valueSpan = document.getElementById(id + 'Value');
            
            slider.addEventListener('input', (e) => {
                const value = parseFloat(e.target.value);
                valueSpan.textContent = value.toFixed(id.includes('Viscosity') || id.includes('Tension') ? 1 : 0);
                
                const paramKey = id.replace(/([A-Z])/g, '_$1').toLowerCase();
                this.params[paramKey] = value;
                
                this.dynamics.updateParams(this.params);
            this.interfaceTracker.orificeWidth = this.params.orifice_width;
            this.updateOrificeConfig();
            this.updateInfoDisplay();
            
            if (id === 'continuousFlow') {
                this.recordFrequencyPoint();
            }
        });
        });
        
        document.getElementById('startBtn').addEventListener('click', () => this.start());
        document.getElementById('pauseBtn').addEventListener('click', () => this.pause());
        document.getElementById('resetBtn').addEventListener('click', () => this.reset());
        document.getElementById('saveSnapshotBtn').addEventListener('click', () => this.saveSnapshot());
        document.getElementById('saveParamsBtn').addEventListener('click', () => this.saveParams());
    }
    
    get flowRegime() { return this.dynamics.flowRegime; }
    get dropletSize() { return this.dynamics.dropletSize; }
    get generationFrequency() { return this.dynamics.generationFrequency; }
    get Ca() { return this.dynamics.dimensionless.Ca; }
    get We() { return this.dynamics.dimensionless.We; }
    get jetLength() { return this.dynamics.jetLength; }
    
    updateOrificeConfig() {
        const scale = this.params.orifice_width / 50;
        this.orificeConfig.width = 60 * scale;
        this.orificeConfig.height = 80 * scale;
    }
    
    updateInfoDisplay() {
        document.getElementById('dropletSize').textContent = this.dropletSize.toFixed(1) + ' μm';
        document.getElementById('frequency').textContent = this.generationFrequency.toFixed(2) + ' Hz';
        document.getElementById('dropletCount').textContent = this.dropletCount;
        document.getElementById('simTime').textContent = this.simulationTime.toFixed(2) + ' s';
        
        const regimeEl = document.getElementById('flowRegime');
        if (regimeEl) {
            const regimeMap = {
                'dripping': '滴流',
                'jetting': '喷射流',
                'threading': '串流'
            };
            const colorMap = {
                'dripping': '#64ff96',
                'jetting': '#ffc832',
                'threading': '#ff6b9d'
            };
            regimeEl.textContent = regimeMap[this.flowRegime] || '未知';
            regimeEl.style.color = colorMap[this.flowRegime] || '#fff';
        }
        
        const confidenceEl = document.getElementById('regimeConfidence');
        if (confidenceEl) {
            const confidence = (this.dynamics.regimeConfidence * 100).toFixed(0);
            confidenceEl.textContent = confidence + '%';
        }
        
        const cvEl = document.getElementById('cvValue');
        if (cvEl) {
            const cv = this.dynamics.getCoefficientOfVariation().toFixed(1);
            cvEl.textContent = cv + '%';
        }
    }
    
    start() {
        if (!this.isRunning) {
            this.isRunning = true;
            this.lastFrameTime = performance.now();
            this.animate();
        }
    }
    
    pause() {
        this.isRunning = false;
    }
    
    reset() {
        this.isRunning = false;
        this.simulationTime = 0;
        this.droplets = [];
        this.dropletCount = 0;
        this.growingDroplet = null;
        this.jetParticles = [];
        this.dropletTrails.clear();
        this.dropletGenerationHistory = [];
        this.frequencyCurveData = [];
        this.lastFlowRateRecorded = null;
        this.dynamics.calculate();
        this.interfaceTracker.timeStep = 0;
        this.updateInfoDisplay();
        this.sizeChart.setData([]);
        this.frequencyChart.setData([]);
        this.draw();
    }
    
    recordFrequencyPoint() {
        const Qc = this.params.continuous_flow_rate;
        const freq = this.generationFrequency;
        
        if (this.lastFlowRateRecorded !== Qc) {
            this.frequencyCurveData.push({ x: Qc, y: freq });
            if (this.frequencyCurveData.length > 20) {
                this.frequencyCurveData.shift();
            }
            this.frequencyChart.setData([...this.frequencyCurveData]);
            this.lastFlowRateRecorded = Qc;
        }
    }
    
    async loadStatistics() {
        try {
            const response = await fetch('/api/statistics/auto?limit=50');
            const stats = await response.json();
            
            if (stats.size_distribution && stats.size_distribution.length > 0) {
                this.sizeChart.setData(stats.size_distribution, null);
            }
            
            if (stats.details && stats.details.length > 0) {
                const freqPoints = stats.details
                    .filter(d => d.continuous_flow_rate != null)
                    .sort((a, b) => a.continuous_flow_rate - b.continuous_flow_rate)
                    .map(d => ({ x: d.continuous_flow_rate, y: d.generation_frequency }));
                
                const uniquePoints = [];
                const seen = new Set();
                for (const p of freqPoints) {
                    const key = Math.round(p.x);
                    if (!seen.has(key)) {
                        seen.add(key);
                        uniquePoints.push(p);
                    }
                }
                
                if (uniquePoints.length >= 2) {
                    this.frequencyCurveData = uniquePoints.slice(-15);
                    this.frequencyChart.setData([...this.frequencyCurveData]);
                }
            }
        } catch (error) {
            console.log('自动统计加载失败（可能无数据）:', error.message);
        }
    }
    
    async refreshSizeDistribution(targetSize = null) {
        try {
            const response = await fetch('/api/statistics/auto?limit=100');
            const stats = await response.json();
            
            if (stats.size_distribution && stats.size_distribution.length > 0) {
                this.sizeChart.setData(stats.size_distribution, targetSize);
            }
        } catch (error) {
            console.error('加载尺寸分布失败:', error);
        }
    }
    
    async getRecommendation(targetSize, targetCv = 3, preferredRegime = 'dripping') {
        await this.recommendationPanel.getRecommendation(targetSize, targetCv, preferredRegime);
    }
    
    animate() {
        if (!this.isRunning) return;
        
        const currentTime = performance.now();
        const deltaTime = (currentTime - this.lastFrameTime) / 1000;
        this.lastFrameTime = currentTime;
        
        this.simulationTime += deltaTime * 0.5;
        
        this.update(deltaTime * 0.5);
        this.draw();
        
        requestAnimationFrame(() => this.animate());
    }
    
    update(deltaTime) {
        const baseSpeed = (this.params.continuous_flow_rate + this.params.dispersed_flow_rate) * 2;
        
        this.continuousFlowParticles.forEach(p => {
            p.x += p.speed * baseSpeed * deltaTime;
            if (p.x > this.channelConfig.x + this.channelConfig.width) {
                p.x = this.channelConfig.x;
            }
        });
        
        this.dispersedFlowParticles.forEach(p => {
            p.y += p.speed * baseSpeed * deltaTime;
            if (p.y > this.orificeConfig.y + this.orificeConfig.height - 20) {
                p.y = 50;
                p.x = this.orificeConfig.x - 20 + Math.random() * 30;
            }
        });
        
        this.dynamics.updateInterfaceState(deltaTime);
        this.interfaceTracker.update(this.dynamics, deltaTime);
        
        if (this.flowRegime === 'dripping') {
            this.jetParticles = [];
            this.updateDripping(deltaTime, baseSpeed);
        } else if (this.flowRegime === 'jetting') {
            this.growingDroplet = null;
            this.updateJetting(deltaTime, baseSpeed);
        } else {
            this.growingDroplet = null;
            this.updateThreading(deltaTime, baseSpeed);
        }
        
        this.droplets.forEach(droplet => {
            droplet.x += droplet.speed * deltaTime;
            
            const oscillation = Math.sin(this.simulationTime * 3 + droplet.x * 0.01) * 3;
            droplet.y = this.channelConfig.y + this.channelConfig.height / 2 + oscillation;
            
            if (!this.dropletTrails.has(droplet.id)) {
                this.dropletTrails.set(droplet.id, []);
            }
            const trail = this.dropletTrails.get(droplet.id);
            trail.push({ x: droplet.x, y: droplet.y, life: 1.0 });
            if (trail.length > 12) trail.shift();
            
            trail.forEach(t => t.life -= deltaTime * 3);
        });
        
        this.droplets = this.droplets.filter(d => d.x < this.channelConfig.x + this.channelConfig.width + 50);
        this.droplets.forEach(d => {
            if (d.x >= this.channelConfig.x + this.channelConfig.width + 50) {
                this.dropletTrails.delete(d.id);
            }
        });
    }
    
    updateDripping(deltaTime, baseSpeed) {
        if (this.generationFrequency > 0) {
            const dropletInterval = 1 / this.generationFrequency;
            
            if (!this.growingDroplet) {
                this.growingDroplet = {
                    x: this.orificeConfig.x + this.orificeConfig.width / 2,
                    y: this.channelConfig.y + this.channelConfig.height / 2,
                    radius: 0,
                    stage: 'filling',
                    stageProgress: 0,
                    growing: true
                };
            }
            
            if (this.growingDroplet && this.growingDroplet.growing) {
                const totalGrowthRate = (this.dropletSize / 2) / dropletInterval;
                const d = this.growingDroplet;
                d.stageProgress += deltaTime / dropletInterval;
                
                if (d.stageProgress < 0.25) {
                    d.stage = 'filling';
                    d.radius += totalGrowthRate * 0.8 * deltaTime;
                } else if (d.stageProgress < 0.55) {
                    d.stage = 'expanding';
                    d.radius += totalGrowthRate * 1.2 * deltaTime;
                } else if (d.stageProgress < 0.85) {
                    d.stage = 'necking';
                    d.radius += totalGrowthRate * 1.1 * deltaTime;
                    d.x += deltaTime * 15;
                } else {
                    d.stage = 'detaching';
                    d.radius += totalGrowthRate * 0.3 * deltaTime;
                    d.x += deltaTime * 40;
                }
                
                const targetRadius = this.dropletSize / 2;
                if (d.radius >= targetRadius || d.stageProgress >= 1.0) {
                    d.growing = false;
                    
                    const newDroplet = {
                        id: Date.now() + Math.random(),
                        x: d.x + d.radius,
                        y: d.y,
                        radius: targetRadius,
                        speed: baseSpeed * 0.8,
                        birthTime: this.simulationTime,
                        isSatellite: false
                    };
                    
                    this.droplets.push(newDroplet);
                    
                    this.dropletGenerationHistory.push({
                        time: this.simulationTime,
                        size: this.dropletSize,
                        frequency: this.generationFrequency,
                        flowRegime: this.flowRegime
                    });
                    if (this.dropletGenerationHistory.length > 100) {
                        this.dropletGenerationHistory.shift();
                    }
                    
                    const cv = this.dynamics.getCoefficientOfVariation();
                    if (cv > 3 && Math.random() < (cv - 3) / 10) {
                        const satellite = {
                            id: Date.now() + Math.random() + 1,
                            x: newDroplet.x + targetRadius * 2,
                            y: newDroplet.y + (Math.random() - 0.5) * targetRadius,
                            radius: targetRadius * (0.2 + Math.random() * 0.2),
                            speed: baseSpeed * 1.1,
                            birthTime: this.simulationTime,
                            isSatellite: true
                        };
                        this.droplets.push(satellite);
                        this.dropletGenerationHistory.push({
                            time: this.simulationTime,
                            size: satellite.radius * 2,
                            isSatellite: true,
                            flowRegime: this.flowRegime
                        });
                        if (this.dropletGenerationHistory.length > 100) {
                            this.dropletGenerationHistory.shift();
                        }
                    }
                    
                    this.dropletCount++;
                    this.lastDropletTime = this.simulationTime;
                    this.growingDroplet = null;
                    this.updateInfoDisplay();
                }
            }
        }
    }
    
    updateJetting(deltaTime, baseSpeed) {
        const maxJetLength = 150 + this.We * 20;
        this.jetLength = Math.min(this.jetLength + baseSpeed * deltaTime * 3, maxJetLength);
        
        const jetEndX = this.orificeConfig.x + this.orificeConfig.width / 2 + this.jetLength;
        
        if (Math.random() < this.generationFrequency * deltaTime) {
            const jetWidth = Math.max(this.dropletSize * 0.3, 5);
            const newDroplet = {
                id: Date.now() + Math.random(),
                x: jetEndX + Math.random() * 5,
                y: this.channelConfig.y + this.channelConfig.height / 2 + (Math.random() - 0.5) * jetWidth,
                radius: this.dropletSize / 2,
                speed: baseSpeed * 1.2,
                birthTime: this.simulationTime,
                isSatellite: false
            };
            this.droplets.push(newDroplet);
            
            this.dropletGenerationHistory.push({
                time: this.simulationTime,
                size: this.dropletSize,
                frequency: this.generationFrequency,
                flowRegime: this.flowRegime
            });
            if (this.dropletGenerationHistory.length > 100) {
                this.dropletGenerationHistory.shift();
            }
            
            const cv = this.dynamics.getCoefficientOfVariation();
            if (cv > 5) {
                const satellite = {
                    id: Date.now() + Math.random() + 1,
                    x: newDroplet.x + this.dropletSize * 1.5,
                    y: newDroplet.y + (Math.random() - 0.5) * jetWidth * 0.5,
                    radius: this.dropletSize / 2 * (0.25 + Math.random() * 0.25),
                    speed: baseSpeed * 1.4,
                    birthTime: this.simulationTime,
                    isSatellite: true
                };
                this.droplets.push(satellite);
                this.dropletGenerationHistory.push({
                    time: this.simulationTime,
                    size: satellite.radius * 2,
                    isSatellite: true,
                    flowRegime: this.flowRegime
                });
                if (this.dropletGenerationHistory.length > 100) {
                    this.dropletGenerationHistory.shift();
                }
            }
            
            this.dropletCount++;
            this.lastDropletTime = this.simulationTime;
            this.updateInfoDisplay();
        }
        
        if (Math.random() < 0.3) {
            this.jetParticles.push({
                x: this.orificeConfig.x + this.orificeConfig.width / 2 + Math.random() * this.jetLength,
                life: 1.0
            });
        }
        
        this.jetParticles.forEach(p => {
            p.x += baseSpeed * deltaTime * 1.5;
            p.life -= deltaTime * 2;
        });
        this.jetParticles = this.jetParticles.filter(p => p.life > 0);
    }
    
    updateThreading(deltaTime, baseSpeed) {
        const threadLength = this.jetLength;
        const startX = this.orificeConfig.x + this.orificeConfig.width / 2;
        const threadEndX = startX + threadLength;
        
        if (Math.random() < this.generationFrequency * deltaTime) {
            const threadWidth = Math.max(this.dropletSize * 0.25, 4);
            const isSatellite = Math.random() < 0.3;
            const size = isSatellite ? this.dropletSize * 0.4 : this.dropletSize;
            
            const newDroplet = {
                id: Date.now() + Math.random(),
                x: threadEndX + Math.random() * 10,
                y: this.channelConfig.y + this.channelConfig.height / 2 + (Math.random() - 0.5) * threadWidth,
                radius: size / 2,
                speed: baseSpeed * 1.1,
                birthTime: this.simulationTime,
                isSatellite: isSatellite
            };
            this.droplets.push(newDroplet);
            
            this.dropletGenerationHistory.push({
                time: this.simulationTime,
                size: size,
                frequency: this.generationFrequency,
                isSatellite: isSatellite,
                flowRegime: this.flowRegime
            });
            if (this.dropletGenerationHistory.length > 100) {
                this.dropletGenerationHistory.shift();
            }
            
            this.dropletCount++;
            this.lastDropletTime = this.simulationTime;
            this.updateInfoDisplay();
        }
        
        if (Math.random() < 0.2) {
            this.jetParticles.push({
                x: startX + Math.random() * threadLength,
                life: 1.0
            });
        }
        
        this.jetParticles.forEach(p => {
            p.x += baseSpeed * deltaTime * 1.2;
            p.life -= deltaTime * 2.5;
        });
        this.jetParticles = this.jetParticles.filter(p => p.life > 0);
    }
    
    draw() {
        const ctx = this.ctx;
        const canvas = this.canvas;
        
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        this.drawBackground();
        this.drawChannel();
        this.drawInterfaceShape();
        this.drawFlowParticles();
        this.drawJetStream();
        this.drawGrowingDroplet();
        this.drawDroplets();
        this.drawLabels();
        this.drawForceIndicator();
    }
    
    drawBackground() {
        const ctx = this.ctx;
        const gradient = ctx.createLinearGradient(0, 0, 0, this.canvas.height);
        gradient.addColorStop(0, '#0a0a15');
        gradient.addColorStop(1, '#0d1020');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        ctx.strokeStyle = 'rgba(0, 212, 255, 0.05)';
        ctx.lineWidth = 1;
        for (let i = 0; i < this.canvas.width; i += 40) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, this.canvas.height);
            ctx.stroke();
        }
        for (let i = 0; i < this.canvas.height; i += 40) {
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(this.canvas.width, i);
            ctx.stroke();
        }
    }
    
    drawChannel() {
        const ctx = this.ctx;
        const cc = this.channelConfig;
        const oc = this.orificeConfig;
        
        ctx.fillStyle = 'rgba(30, 40, 60, 0.8)';
        ctx.strokeStyle = 'rgba(0, 212, 255, 0.5)';
        ctx.lineWidth = 3;
        
        ctx.beginPath();
        ctx.roundRect(cc.x, cc.y, cc.width, cc.height, 10);
        ctx.fill();
        ctx.stroke();
        
        const channelGradient = ctx.createLinearGradient(cc.x, cc.y, cc.x, cc.y + cc.height);
        channelGradient.addColorStop(0, 'rgba(0, 150, 255, 0.15)');
        channelGradient.addColorStop(0.5, 'rgba(0, 200, 255, 0.1)');
        channelGradient.addColorStop(1, 'rgba(0, 150, 255, 0.15)');
        ctx.fillStyle = channelGradient;
        ctx.fill();
        
        oc.y = cc.y + (cc.height - oc.height) / 2;
        ctx.fillStyle = 'rgba(40, 30, 60, 0.9)';
        ctx.strokeStyle = 'rgba(255, 100, 200, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(oc.x, cc.y - 80, oc.width, 100, [8, 8, 0, 0]);
        ctx.fill();
        ctx.stroke();
        
        const orificeGradient = ctx.createLinearGradient(oc.x, cc.y - 80, oc.x + oc.width, cc.y - 80);
        orificeGradient.addColorStop(0, 'rgba(255, 100, 200, 0.2)');
        orificeGradient.addColorStop(0.5, 'rgba(255, 150, 220, 0.15)');
        orificeGradient.addColorStop(1, 'rgba(255, 100, 200, 0.2)');
        ctx.fillStyle = orificeGradient;
        ctx.fill();
        
        ctx.fillStyle = 'rgba(255, 100, 200, 0.3)';
        ctx.fillRect(oc.x + 5, cc.y + 5, oc.width - 10, oc.height - 10);
    }
    
    drawFlowParticles() {
        const ctx = this.ctx;
        
        ctx.fillStyle = 'rgba(0, 200, 255, 0.6)';
        this.continuousFlowParticles.forEach(p => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
            ctx.fill();
        });
        
        ctx.fillStyle = 'rgba(255, 150, 220, 0.7)';
        this.dispersedFlowParticles.forEach(p => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
            ctx.fill();
        });
    }
    
    drawInterfaceShape() {
        if (this.flowRegime !== 'dripping') return;
        
        const ctx = this.ctx;
        const shape = this.interfaceTracker.getInterfaceShape();
        const points = shape.points;
        
        if (points.length < 3) return;
        
        ctx.save();
        
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        
        for (let i = 1; i < points.length; i++) {
            ctx.lineTo(points[i].x, points[i].y);
        }
        
        const interfaceGradient = ctx.createLinearGradient(
            this.orificeConfig.x, 0,
            this.orificeConfig.x + 100, 0
        );
        interfaceGradient.addColorStop(0, 'rgba(255, 150, 220, 0.6)');
        interfaceGradient.addColorStop(1, 'rgba(255, 100, 200, 0.3)');
        
        ctx.fillStyle = interfaceGradient;
        ctx.fill();
        
        ctx.strokeStyle = 'rgba(255, 180, 230, 0.8)';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        const neck = shape.neck;
        if (neck.length >= 2) {
            ctx.strokeStyle = 'rgba(255, 80, 180, 0.9)';
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(neck[0].x, neck[0].y);
            ctx.lineTo(neck[1].x, neck[1].y);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        
        ctx.restore();
    }
    
    drawForceIndicator() {
        const ctx = this.ctx;
        const cc = this.channelConfig;
        
        const forces = this.interfaceTracker.getForceBalance();
        
        const startX = cc.x + 20;
        const startY = cc.y + cc.height + 30;
        const maxWidth = 200;
        const barHeight = 12;
        
        ctx.font = '10px "Segoe UI", sans-serif';
        ctx.fillStyle = 'rgba(200, 200, 200, 0.8)';
        ctx.fillText('力平衡:', startX, startY - 8);
        
        const items = [
            { label: '张力', ratio: forces.tension_ratio, color: '#64ff96' },
            { label: '粘性', ratio: forces.viscous_ratio, color: '#00d4ff' },
            { label: '惯性', ratio: forces.inertial_ratio, color: '#ffc832' }
        ];
        
        let offsetX = startX;
        items.forEach(item => {
            const width = item.ratio * maxWidth;
            ctx.fillStyle = item.color + '99';
            ctx.fillRect(offsetX, startY, width, barHeight);
            ctx.fillStyle = item.color;
            ctx.fillText(item.label + ' ' + (item.ratio * 100).toFixed(0) + '%', offsetX, startY + barHeight + 12);
            offsetX += maxWidth / 3 + 10;
        });
    }
    
    drawJetStream() {
        if (this.flowRegime === 'dripping' || this.jetLength <= 0) return;
        
        const ctx = this.ctx;
        const cc = this.channelConfig;
        const oc = this.orificeConfig;
        const startX = oc.x + oc.width / 2;
        const endX = startX + this.jetLength;
        const midY = cc.y + cc.height / 2;
        const jetWidth = Math.max(this.dropletSize * 0.4, 6);
        
        const isThreading = this.flowRegime === 'threading';
        
        ctx.save();
        
        ctx.beginPath();
        ctx.moveTo(startX, midY - jetWidth / 2);
        for (let x = startX; x <= endX; x += 3) {
            const t = (x - startX) / this.jetLength;
            const wobble = Math.sin(this.simulationTime * 8 + x * 0.05) * (2 + t * 4);
            const widthTaper = jetWidth / 2 * (1 - t * 0.3);
            ctx.lineTo(x, midY - widthTaper + wobble);
        }
        for (let x = endX; x >= startX; x -= 3) {
            const t = (x - startX) / this.jetLength;
            const wobble = Math.sin(this.simulationTime * 8 + x * 0.05) * (2 + t * 4);
            const widthTaper = jetWidth / 2 * (1 - t * 0.3);
            ctx.lineTo(x, midY + widthTaper + wobble);
        }
        ctx.closePath();
        
        const jetGradient = ctx.createLinearGradient(startX, midY, endX, midY);
        if (isThreading) {
            jetGradient.addColorStop(0, 'rgba(255, 100, 180, 0.8)');
            jetGradient.addColorStop(0.7, 'rgba(255, 80, 160, 0.6)');
            jetGradient.addColorStop(1, 'rgba(255, 60, 140, 0.4)');
        } else {
            jetGradient.addColorStop(0, 'rgba(255, 130, 200, 0.7)');
            jetGradient.addColorStop(0.7, 'rgba(255, 100, 180, 0.5)');
            jetGradient.addColorStop(1, 'rgba(255, 80, 160, 0.3)');
        }
        ctx.fillStyle = jetGradient;
        ctx.fill();
        
        ctx.strokeStyle = isThreading ? 'rgba(255, 150, 200, 0.7)' : 'rgba(255, 180, 220, 0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        this.jetParticles.forEach(p => {
            ctx.fillStyle = `rgba(255, 180, 230, ${p.life * 0.6})`;
            ctx.beginPath();
            ctx.arc(p.x, midY + Math.sin(this.simulationTime * 10 + p.x * 0.1) * 3, 1.5, 0, Math.PI * 2);
            ctx.fill();
        });
        
        ctx.restore();
    }
    
    drawGrowingDroplet() {
        if (!this.growingDroplet) return;
        
        const ctx = this.ctx;
        const d = this.growingDroplet;
        
        ctx.save();
        
        const stageColors = {
            filling: { inner: 'rgba(255, 160, 225, 0.95)', mid: 'rgba(255, 110, 205, 0.8)', outer: 'rgba(255, 60, 185, 0.6)' },
            expanding: { inner: 'rgba(255, 150, 220, 0.95)', mid: 'rgba(255, 100, 200, 0.8)', outer: 'rgba(255, 50, 180, 0.6)' },
            necking: { inner: 'rgba(255, 140, 215, 0.95)', mid: 'rgba(255, 90, 195, 0.8)', outer: 'rgba(255, 40, 175, 0.6)' },
            detaching: { inner: 'rgba(255, 130, 210, 0.95)', mid: 'rgba(255, 80, 190, 0.8)', outer: 'rgba(255, 30, 170, 0.6)' }
        };
        const colors = stageColors[d.stage] || stageColors.filling;
        
        const gradient = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.radius);
        gradient.addColorStop(0, colors.inner + ')');
        gradient.addColorStop(0.7, colors.mid + ')');
        gradient.addColorStop(1, colors.outer + ')');
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
        ctx.fill();
        
        if (d.stage === 'necking' || d.stage === 'detaching') {
            const neckX = this.orificeConfig.x + this.orificeConfig.width / 2;
            const neckWidth = Math.max(d.radius * 0.3, 4);
            ctx.beginPath();
            ctx.moveTo(neckX - neckWidth, d.y - neckWidth);
            ctx.quadraticCurveTo(neckX, d.y - neckWidth * 0.5, d.x - d.radius * 0.3, d.y - neckWidth);
            ctx.quadraticCurveTo(neckX, d.y, d.x - d.radius * 0.3, d.y + neckWidth);
            ctx.quadraticCurveTo(neckX, d.y + neckWidth * 0.5, neckX - neckWidth, d.y + neckWidth);
            ctx.closePath();
            ctx.fillStyle = 'rgba(255, 120, 200, 0.75)';
            ctx.fill();
            
            ctx.strokeStyle = 'rgba(255, 80, 180, 0.9)';
            ctx.lineWidth = 2;
            ctx.stroke();
        }
        
        ctx.strokeStyle = 'rgba(255, 200, 230, 0.85)';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath();
        ctx.arc(d.x - d.radius * 0.3, d.y - d.radius * 0.3, d.radius * 0.2, 0, Math.PI * 2);
        ctx.fill();
        
        const stageLabels = {
            filling: '填充',
            expanding: '膨胀',
            necking: '颈缩',
            detaching: '脱落'
        };
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.font = 'bold 10px "Segoe UI", sans-serif';
        ctx.fillText(stageLabels[d.stage] || '', d.x + d.radius + 5, d.y);
        ctx.fillText(`${(d.stageProgress * 100).toFixed(0)}%`, d.x + d.radius + 5, d.y + 12);
        
        ctx.restore();
    }
    
    drawDroplets() {
        const ctx = this.ctx;
        
        this.droplets.forEach(droplet => {
            const trail = this.dropletTrails.get(droplet.id);
            if (trail && trail.length > 1) {
                ctx.save();
                for (let i = 1; i < trail.length; i++) {
                    const t = trail[i];
                    const prevT = trail[i - 1];
                    const alpha = t.life * 0.3;
                    const r = droplet.radius * (0.2 + (i / trail.length) * 0.6);
                    
                    const gradient = ctx.createRadialGradient(t.x, t.y, 0, t.x, t.y, r);
                    gradient.addColorStop(0, `rgba(255, 150, 220, ${alpha})`);
                    gradient.addColorStop(1, `rgba(255, 80, 180, 0)`);
                    
                    ctx.fillStyle = gradient;
                    ctx.beginPath();
                    ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }
        });
        
        this.droplets.forEach(droplet => {
            ctx.save();
            
            const alpha = droplet.isSatellite ? 0.75 : 1;
            const gradient = ctx.createRadialGradient(
                droplet.x, droplet.y, 0,
                droplet.x, droplet.y, droplet.radius
            );
            gradient.addColorStop(0, `rgba(255, 180, 220, ${0.95 * alpha})`);
            gradient.addColorStop(0.6, `rgba(255, 120, 200, ${0.85 * alpha})`);
            gradient.addColorStop(1, `rgba(255, 80, 180, ${0.7 * alpha})`);
            
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(droplet.x, droplet.y, droplet.radius, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.strokeStyle = `rgba(255, 220, 240, ${0.9 * alpha})`;
            ctx.lineWidth = droplet.isSatellite ? 1 : 2;
            ctx.stroke();
            
            ctx.fillStyle = `rgba(255, 255, 255, ${0.4 * alpha})`;
            ctx.beginPath();
            ctx.arc(
                droplet.x - droplet.radius * 0.35,
                droplet.y - droplet.radius * 0.35,
                droplet.radius * 0.25,
                0, Math.PI * 2
            );
            ctx.fill();
            
            if (droplet.isSatellite) {
                ctx.strokeStyle = 'rgba(255, 200, 230, 0.5)';
                ctx.setLineDash([2, 2]);
                ctx.beginPath();
                ctx.arc(droplet.x, droplet.y, droplet.radius + 2, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);
            }
            
            ctx.restore();
        });
    }
    
    drawLabels() {
        const ctx = this.ctx;
        const cc = this.channelConfig;
        const oc = this.orificeConfig;
        
        ctx.font = '12px "Segoe UI", sans-serif';
        ctx.fillStyle = 'rgba(0, 212, 255, 0.8)';
        ctx.fillText('连续相 (Continuous Phase)', cc.x + 10, cc.y - 15);
        
        ctx.fillStyle = 'rgba(255, 150, 220, 0.8)';
        ctx.fillText('分散相 (Dispersed Phase)', oc.x, cc.y - 90);
        
        const regimeColorMap = {
            'dripping': 'rgba(100, 255, 150, 0.9)',
            'jetting': 'rgba(255, 200, 50, 0.9)',
            'threading': 'rgba(255, 107, 157, 0.9)'
        };
        const regimeTextMap = {
            'dripping': '滴流 (Dripping)',
            'jetting': '喷射流 (Jetting)',
            'threading': '串流 (Threading)'
        };
        const regimeColor = regimeColorMap[this.flowRegime] || '#fff';
        const regimeText = regimeTextMap[this.flowRegime] || '未知';
        ctx.fillStyle = regimeColor;
        ctx.font = 'bold 13px "Segoe UI", sans-serif';
        ctx.fillText('流型: ' + regimeText, cc.x + cc.width - 240, cc.y - 15);
        
        const conf = (this.dynamics.regimeConfidence * 100).toFixed(0);
        ctx.font = '10px "Segoe UI", sans-serif';
        ctx.fillStyle = 'rgba(200, 200, 200, 0.7)';
        ctx.fillText('置信度: ' + conf + '%', cc.x + cc.width - 240, cc.y + 2);
        
        const dimless = this.dynamics.dimensionless;
        const { Ca, We, lambda, phi } = dimless;
        ctx.fillStyle = 'rgba(200, 200, 200, 0.6)';
        ctx.fillText(
            `Ca=${Ca.toFixed(4)}  We=${We.toFixed(3)}  λ=${lambda.toFixed(2)}  φ=${phi.toFixed(3)}`,
            cc.x + cc.width - 400, cc.y + 18
        );
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.font = '10px "Segoe UI", sans-serif';
        
        const midY = cc.y + cc.height / 2;
        ctx.beginPath();
        ctx.moveTo(cc.x + 100, midY);
        ctx.lineTo(cc.x + 180, midY);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.fillText(this.params.channel_width + ' μm', cc.x + 120, midY - 8);
        
        if (this.dropletSize > 0 && this.droplets.length > 0) {
            const sampleDroplet = this.droplets[0];
            ctx.beginPath();
            ctx.moveTo(sampleDroplet.x - sampleDroplet.radius, sampleDroplet.y + sampleDroplet.radius + 10);
            ctx.lineTo(sampleDroplet.x + sampleDroplet.radius, sampleDroplet.y + sampleDroplet.radius + 10);
            ctx.strokeStyle = 'rgba(255, 150, 220, 0.5)';
            ctx.stroke();
            
            ctx.fillStyle = 'rgba(255, 150, 220, 0.8)';
            ctx.fillText(this.dropletSize.toFixed(1) + ' μm', sampleDroplet.x - 15, sampleDroplet.y + sampleDroplet.radius + 22);
        }
    }
    
    async saveParams() {
        try {
            const response = await fetch('/api/params', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    continuous_flow_rate: this.params.continuous_flow_rate,
                    dispersed_flow_rate: this.params.dispersed_flow_rate,
                    continuous_viscosity: this.params.continuous_viscosity,
                    dispersed_viscosity: this.params.dispersed_viscosity,
                    interfacial_tension: this.params.interfacial_tension,
                    channel_width: this.params.channel_width,
                    orifice_width: this.params.orifice_width
                })
            });
            
            const data = await response.json();
            this.currentParamsId = data.id;
            this.showNotification('参数已保存', 'success');
        } catch (error) {
            this.showNotification('保存参数失败: ' + error.message, 'error');
        }
    }
    
    async saveSnapshot() {
        try {
            const stats = this.dynamics.getStatistics();
            
            const snapshotData = JSON.stringify({
                droplets: this.droplets.map(d => ({ x: d.x, y: d.y, radius: d.radius, isSatellite: d.isSatellite })),
                growingDroplet: this.growingDroplet,
                dynamics: this.dynamics.getDebugInfo()
            });
            
            const response = await fetch('/api/snapshots', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    params_id: this.currentParamsId,
                    droplet_size: this.dropletSize,
                    generation_frequency: this.generationFrequency,
                    timestamp: this.simulationTime,
                    droplet_count: this.dropletCount,
                    snapshot_data: snapshotData,
                    size_mean: stats.size_mean,
                    size_std: stats.size_std,
                    size_cv: stats.size_cv,
                    size_min: stats.size_min,
                    size_max: stats.size_max,
                    size_distribution: stats.size_distribution,
                    flow_regime: stats.flow_regime
                })
            });
            
            await response.json();
            this.showNotification('快照已保存', 'success');
            this.loadSnapshots();
            this.refreshSizeDistribution();
        } catch (error) {
            this.showNotification('保存快照失败: ' + error.message, 'error');
        }
    }
    
    async loadSnapshots() {
        try {
            const response = await fetch('/api/snapshots');
            const snapshots = await response.json();
            this.renderSnapshots(snapshots);
        } catch (error) {
            console.error('加载快照失败:', error);
        }
    }
    
    renderSnapshots(snapshots) {
        const listEl = document.getElementById('snapshotList');
        
        if (snapshots.length === 0) {
            listEl.innerHTML = '<p class="empty">暂无快照</p>';
            return;
        }
        
        listEl.innerHTML = snapshots.map(s => {
            const regime = s.flow_regime || 'dripping';
            const regimeLabel = regime === 'jetting' ? '喷射流' : '滴流';
            const regimeColor = regime === 'jetting' ? '#ffc832' : '#64ff96';
            const statsHtml = s.size_mean != null ? `
                <div class="snapshot-stats">
                    均值: ${s.size_mean.toFixed(1)}μm | 
                    标准差: ${s.size_std.toFixed(2)}μm | 
                    CV: ${s.size_cv.toFixed(1)}%
                </div>
                <div class="snapshot-stats">
                    范围: ${s.size_min.toFixed(1)}~${s.size_max.toFixed(1)}μm
                </div>
            ` : '';
            
            return `
            <div class="snapshot-item" data-id="${s.id}">
                <div class="snapshot-header">
                    <span class="snapshot-id">#${s.id}</span>
                    <div>
                        <span class="snapshot-regime" style="color:${regimeColor}">${regimeLabel}</span>
                        <span class="snapshot-time">${new Date(s.created_at).toLocaleTimeString()}</span>
                        <button class="delete-btn" onclick="simulation.deleteSnapshot(${s.id})">删除</button>
                    </div>
                </div>
                <div class="snapshot-details">
                    尺寸: ${s.droplet_size.toFixed(1)}μm | 
                    频率: ${s.generation_frequency.toFixed(2)}Hz | 
                    数量: ${s.droplet_count}
                </div>
                ${statsHtml}
            </div>
        `;
        }).join('');
    }
    
    async deleteSnapshot(id) {
        try {
            await fetch(`/api/snapshots/${id}`, { method: 'DELETE' });
            this.showNotification('快照已删除', 'success');
            this.loadSnapshots();
        } catch (error) {
            this.showNotification('删除失败', 'error');
        }
    }
    
    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 15px 25px;
            border-radius: 8px;
            color: white;
            font-weight: 600;
            z-index: 1000;
            animation: slideIn 0.3s ease;
            ${type === 'success' ? 'background: linear-gradient(135deg, #00cc66, #009944);' : ''}
            ${type === 'error' ? 'background: linear-gradient(135deg, #ff6666, #cc3333);' : ''}
            ${type === 'info' ? 'background: linear-gradient(135deg, #00d4ff, #0099cc);' : ''}
        `;
        notification.textContent = message;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }
}

const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOut {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(100%); opacity: 0; }
    }
`;
document.head.appendChild(style);

const simulation = new DropletSimulation();

function applyRecommendation(index) {
    if (!window.recommendationData || !window.recommendationData.recommendations[index]) {
        simulation.showNotification('推荐数据不可用', 'error');
        return;
    }
    
    const rec = window.recommendationData.recommendations[index];
    const params = rec.params;
    
    document.getElementById('continuousFlow').value = params.continuous_flow_rate;
    document.getElementById('continuousFlowValue').textContent = params.continuous_flow_rate.toFixed(0);
    
    document.getElementById('dispersedFlow').value = params.dispersed_flow_rate;
    document.getElementById('dispersedFlowValue').textContent = params.dispersed_flow_rate.toFixed(0);
    
    document.getElementById('continuousViscosity').value = params.continuous_viscosity;
    document.getElementById('continuousViscosityValue').textContent = params.continuous_viscosity.toFixed(1);
    
    document.getElementById('dispersedViscosity').value = params.dispersed_viscosity;
    document.getElementById('dispersedViscosityValue').textContent = params.dispersed_viscosity.toFixed(1);
    
    document.getElementById('interfacialTension').value = params.interfacial_tension;
    document.getElementById('interfacialTensionValue').textContent = params.interfacial_tension.toFixed(1);
    
    document.getElementById('channelWidth').value = params.channel_width;
    document.getElementById('channelWidthValue').textContent = params.channel_width.toFixed(0);
    
    document.getElementById('orificeWidth').value = params.orifice_width;
    document.getElementById('orificeWidthValue').textContent = params.orifice_width.toFixed(0);
    
    simulation.params = {
        continuous_flow_rate: params.continuous_flow_rate,
        dispersed_flow_rate: params.dispersed_flow_rate,
        continuous_viscosity: params.continuous_viscosity,
        dispersed_viscosity: params.dispersed_viscosity,
        interfacial_tension: params.interfacial_tension,
        channel_width: params.channel_width,
        orifice_width: params.orifice_width
    };
    
    simulation.dynamics.updateParams(simulation.params);
    simulation.interfaceTracker.orificeWidth = simulation.params.orifice_width;
    simulation.updateOrificeConfig();
    simulation.updateInfoDisplay();
    simulation.recordFrequencyPoint();
    
    simulation.showNotification('已应用推荐参数', 'success');
}

function refreshRecommendation() {
    const targetSize = parseFloat(document.getElementById('targetSizeInput').value) || 80;
    const targetCv = parseFloat(document.getElementById('targetCvInput').value) || 3;
    const preferredRegime = document.getElementById('targetRegimeSelect').value || 'dripping';
    simulation.getRecommendation(targetSize, targetCv, preferredRegime);
}

function getRecommendationFromPanel() {
    refreshRecommendation();
}
