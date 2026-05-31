class DropletDynamics {
    constructor(params) {
        this.params = params;
        this.dimensionless = {};
        this.interfaceState = {
            position: 0,
            curvature: 0,
            velocity: 0,
            neckWidth: 0
        };
        this.flowRegime = 'dripping';
        this.regimeConfidence = 0;
        this.dropletSize = 0;
        this.generationFrequency = 0;
        this.jetLength = 0;
        this.modelConstants = {
            C_dripping: 0.84,
            C_jetting: 1.2,
            n_lambda: 0.28,
            n_phi: 0.52,
            n_Ca: -0.32,
            We_jetting_threshold: 3.0,
            Ca_jetting_threshold: 0.3,
            We_threading_threshold: 10.0,
            interface_tracking_coeff: 0.15,
            neck_rupture_coeff: 1.2
        };
        this.calculate();
    }

    updateParams(params) {
        this.params = { ...this.params, ...params };
        this.calculate();
    }

    calculate() {
        this.calculateDimensionlessNumbers();
        this.determineFlowRegime();
        this.calculateDropletSize();
        this.calculateGenerationFrequency();
        this.updateInterfaceState();
    }

    calculateDimensionlessNumbers() {
        const {
            continuous_flow_rate: Qc,
            dispersed_flow_rate: Qd,
            continuous_viscosity: mu_c,
            dispersed_viscosity: mu_d,
            interfacial_tension: gamma,
            channel_width: w_c,
            orifice_width: w_o
        } = this.params;

        const rho_c = 1000;
        const rho_d = 900;
        const h = 50e-6;

        const A_c = w_c * 1e-6 * h;
        const A_o = w_o * 1e-6 * h;

        const Qc_m3s = Qc * 1e-9 / 60;
        const Qd_m3s = Qd * 1e-9 / 60;

        const v_c = Qc_m3s / A_c;
        const v_d = Qd_m3s / A_o;
        const v_total = (Qc_m3s + Qd_m3s) / (w_c * 1e-6 * h);

        this.dimensionless = {
            Ca: (mu_c * 1e-3 * v_c) / (gamma * 1e-3),
            Ca_d: (mu_d * 1e-3 * v_d) / (gamma * 1e-3),
            We: (rho_d * v_d * v_d * w_o * 1e-6) / (gamma * 1e-3),
            We_c: (rho_c * v_c * v_c * w_o * 1e-6) / (gamma * 1e-3),
            Re_c: (rho_c * v_c * w_o * 1e-6) / (mu_c * 1e-3),
            Re_d: (rho_d * v_d * w_o * 1e-6) / (mu_d * 1e-3),
            lambda: mu_d / mu_c,
            phi: Qd / Qc,
            alpha: Qd / (Qc + Qd),
            v_ratio: v_d / v_c,
            Bo: (rho_c - rho_d) * 9.81 * (w_o * 1e-6) ** 2 / (gamma * 1e-3),
            Oh_d: Math.sqrt(mu_d * 1e-3 / (rho_d * gamma * 1e-3 * w_o * 1e-6)),
            Oh_c: Math.sqrt(mu_c * 1e-3 / (rho_c * gamma * 1e-3 * w_o * 1e-6)),
            v_c: v_c,
            v_d: v_d,
            v_total: v_total,
            Qc_m3s: Qc_m3s,
            Qd_m3s: Qd_m3s
        };
    }

    determineFlowRegime() {
        const { Ca, We, lambda, phi, Re_c } = this.dimensionless;
        const {
            We_jetting_threshold,
            Ca_jetting_threshold,
            We_threading_threshold
        } = this.modelConstants;

        let regime = 'dripping';
        let confidence = 0;

        const jetting_score = 0;
        const dripping_score = 0;
        const threading_score = 0;

        if (We > We_jetting_threshold) {
            regime = 'jetting';
            confidence = Math.min((We - We_jetting_threshold) / 2, 1.0);
        } else if (Ca > Ca_jetting_threshold && We > 1.0) {
            regime = 'jetting';
            confidence = Math.min((Ca - Ca_jetting_threshold) / 0.3, 1.0);
        } else if (We > We_threading_threshold && lambda > 2) {
            regime = 'threading';
            confidence = 0.7;
        } else {
            regime = 'dripping';
            confidence = Math.max(
                1 - (We / We_jetting_threshold),
                1 - (Ca / Ca_jetting_threshold)
            );
        }

        if (regime === 'dripping' && lambda > 10 && phi > 0.5) {
            regime = 'threading';
            confidence = 0.6;
        }

        if (regime === 'jetting' && Re_c > 100 && lambda > 5) {
            confidence *= 1.2;
        }

        const transition_region = 
            Math.abs(We - We_jetting_threshold) < 1.0 ||
            Math.abs(Ca - Ca_jetting_threshold) < 0.1;
        
        if (transition_region) {
            confidence *= 0.7;
        }

        this.flowRegime = regime;
        this.regimeConfidence = Math.min(confidence, 1.0);
    }

    calculateDropletSize() {
        const { lambda, phi, Ca, We } = this.dimensionless;
        const { orifice_width: w_o, channel_width: w_c } = this.params;
        const { C_dripping, C_jetting, n_lambda, n_phi, n_Ca } = this.modelConstants;

        let d_d, d_scaled;
        const min_size = w_o * 0.6;
        const max_size = w_c * 2.5;

        const lambda_correction = Math.pow(lambda, n_lambda);
        const phi_correction = Math.pow(phi, n_phi);
        const Ca_correction = Math.pow(Ca, n_Ca);

        const base_diameter = w_o * (1 + C_dripping * phi_correction * lambda_correction * Ca_correction);

        switch (this.flowRegime) {
            case 'dripping':
                d_d = base_diameter;
                const saturation_correction = 1 - Math.exp(-lambda / 5);
                d_d *= (1 + 0.1 * saturation_correction);
                break;

            case 'jetting':
                const jet_diameter = w_o * Math.pow(phi, 0.5) * 
                    Math.pow(1 + lambda, 0.15) * Math.pow(Ca, 0.15);
                d_d = jet_diameter * C_jetting;
                
                if (We > 5) {
                    d_d *= Math.pow(We / 5, -0.2);
                }
                break;

            case 'threading':
                const thread_diameter = w_o * Math.pow(phi, 0.6) * 
                    Math.pow(lambda, 0.1) * Math.pow(Ca, -0.1);
                d_d = thread_diameter * 2.0;
                
                const satellite_factor = Math.min(We / 10, 1.0);
                d_d *= (1 + 0.2 * satellite_factor);
                break;

            default:
                d_d = base_diameter;
        }

        d_scaled = Math.min(Math.max(d_d, min_size), max_size);

        if (this.regimeConfidence < 0.5) {
            const jetting_d = w_o * Math.pow(phi, 0.5) * 
                Math.pow(1 + lambda, 0.15) * Math.pow(Ca, 0.15) * C_jetting;
            const dripping_d = base_diameter;
            
            d_scaled = dripping_d * (1 - this.regimeConfidence) + 
                       jetting_d * this.regimeConfidence;
            d_scaled = Math.min(Math.max(d_scaled, min_size), max_size);
        }

        this.dropletSize = d_scaled;
    }

    calculateGenerationFrequency() {
        const { Qd_m3s } = this.dimensionless;
        const d = this.dropletSize * 1e-6;

        const dropletVolume = (4 / 3) * Math.PI * Math.pow(d / 2, 3);
        let frequency = Qd_m3s / dropletVolume;

        if (this.flowRegime === 'jetting') {
            const instability_wavelength = Math.PI * d * Math.sqrt(2 * (1 + this.dimensionless.lambda));
            const jet_velocity = this.dimensionless.v_d;
            const jet_frequency = jet_velocity / instability_wavelength;
            
            frequency = Math.min(frequency, jet_frequency * 1.5);
        }

        if (this.flowRegime === 'threading') {
            frequency *= 0.7;
        }

        if (this.regimeConfidence < 0.3) {
            frequency *= (0.8 + 0.4 * this.regimeConfidence);
        }

        if (!isFinite(frequency) || frequency <= 0) {
            const { dispersed_flow_rate: Qd } = this.params;
            frequency = Math.max(Qd / (this.dropletSize * 0.1), 0.1);
        }

        this.generationFrequency = frequency;
    }

    updateInterfaceState(dt = 0) {
        const { v_d, Ca, We } = this.dimensionless;
        const { orifice_width: w_o } = this.params;
        const { interface_tracking_coeff, neck_rupture_coeff } = this.modelConstants;

        this.interfaceState.velocity = v_d * interface_tracking_coeff;
        this.interfaceState.position += this.interfaceState.velocity * dt;

        const expected_neck = w_o * (1 - Math.min(Ca * 2, 0.8));
        this.interfaceState.neckWidth = Math.max(expected_neck, w_o * 0.2);

        if (this.flowRegime === 'jetting') {
            const max_jet_length = w_o * (2 + We * 0.5);
            const current_length = w_o + (We / 5) * w_o;
            this.jetLength = Math.min(current_length, max_jet_length);
            
            this.interfaceState.curvature = 2 / (this.jetLength * 0.3);
        } else if (this.flowRegime === 'dripping') {
            const neck_radius = this.interfaceState.neckWidth / 2;
            this.interfaceState.curvature = 2 / neck_radius;
            this.jetLength = 0;
        } else {
            this.jetLength = w_o * (3 + We * 0.3);
            this.interfaceState.curvature = 1 / (this.jetLength * 0.5);
        }

        if (this.interfaceState.position > w_o * neck_rupture_coeff) {
            this.interfaceState.position = 0;
        }
    }

    getRegimeTransitionProbability() {
        const { Ca, We } = this.dimensionless;
        const { We_jetting_threshold, Ca_jetting_threshold } = this.modelConstants;

        const distance_from_boundary = Math.min(
            Math.abs(We - We_jetting_threshold) / We_jetting_threshold,
            Math.abs(Ca - Ca_jetting_threshold) / Ca_jetting_threshold
        );

        return Math.max(0, 1 - distance_from_boundary);
    }

    getDropletSizeDistribution(n = 50) {
        const cv = this.getCoefficientOfVariation();
        const mean = this.dropletSize;
        const std = mean * cv / 100;

        const sizes = [];
        for (let i = 0; i < n; i++) {
            const u1 = Math.random();
            const u2 = Math.random();
            const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
            const size = mean + z * std;
            sizes.push(Math.max(size, mean * 0.5));
        }

        const binCount = Math.min(Math.max(Math.ceil(Math.sqrt(n)), 3), 10);
        const min = Math.min(...sizes);
        const max = Math.max(...sizes);
        const binWidth = (max - min) / binCount || 1;
        
        const bins = [];
        for (let i = 0; i < binCount; i++) {
            bins.push({
                min: min + i * binWidth,
                max: min + (i + 1) * binWidth,
                count: 0
            });
        }
        
        sizes.forEach(s => {
            const idx = Math.min(Math.floor((s - min) / binWidth), binCount - 1);
            if (idx >= 0 && idx < binCount) bins[idx].count++;
        });

        return {
            sizes,
            mean,
            std,
            cv,
            min,
            max,
            bins
        };
    }

    getCoefficientOfVariation() {
        let cv;
        const { lambda, Ca, We } = this.dimensionless;

        switch (this.flowRegime) {
            case 'dripping':
                cv = 1 + 2 * (1 - Math.exp(-lambda / 5)) + Ca * 10;
                break;
            case 'jetting':
                cv = 3 + 5 * Math.max(0, We - 3);
                break;
            case 'threading':
                cv = 8 + 3 * lambda;
                break;
            default:
                cv = 5;
        }

        return Math.min(cv, 30);
    }

    getStatistics() {
        const dist = this.getDropletSizeDistribution(100);
        
        return {
            size_mean: dist.mean,
            size_std: dist.std,
            size_cv: dist.cv,
            size_min: dist.min,
            size_max: dist.max,
            size_distribution: JSON.stringify(dist.bins),
            flow_regime: this.flowRegime,
            regime_confidence: this.regimeConfidence
        };
    }

    getDebugInfo() {
        return {
            params: { ...this.params },
            dimensionless: { ...this.dimensionless },
            flowRegime: this.flowRegime,
            regimeConfidence: this.regimeConfidence,
            dropletSize: this.dropletSize,
            generationFrequency: this.generationFrequency,
            jetLength: this.jetLength,
            interfaceState: { ...this.interfaceState },
            transitionProbability: this.getRegimeTransitionProbability()
        };
    }
}

class InterfaceTracker {
    constructor(orificeX, orificeY, orificeWidth) {
        this.orificeX = orificeX;
        this.orificeY = orificeY;
        this.orificeWidth = orificeWidth;
        
        this.interfacePoints = [];
        this.neckPoints = [];
        this.dispersedPhaseVolume = 0;
        
        this.interfaceTensionForce = 0;
        this.viscousDragForce = 0;
        this.inertialForce = 0;
        
        this.timeStep = 0;
    }

    update(dynamics, dt) {
        this.timeStep++;
        
        const { Ca, We, lambda, v_d } = dynamics.dimensionless;
        const w_o = this.orificeWidth;
        
        const n_points = 20;
        this.interfacePoints = [];
        
        if (dynamics.flowRegime === 'dripping') {
            const growthPhase = (dynamics.interfaceState.position / w_o) % 1.0;
            const dropletRadius = (w_o / 2) * (0.5 + growthPhase * 0.8);
            
            for (let i = 0; i < n_points; i++) {
                const theta = -Math.PI / 2 + (Math.PI * i) / (n_points - 1);
                const r = dropletRadius;
                const x = this.orificeX + this.orificeWidth / 2 + r * Math.cos(theta);
                const y = this.orificeY + r * Math.sin(theta);
                this.interfacePoints.push({ x, y, theta });
            }
            
            const neckWidth = Math.max(w_o * (1 - growthPhase * 0.7), w_o * 0.3);
            this.neckPoints = [
                { x: this.orificeX + this.orificeWidth / 2 - neckWidth / 2, y: this.orificeY - 5 },
                { x: this.orificeX + this.orificeWidth / 2 + neckWidth / 2, y: this.orificeY - 5 }
            ];
            
            this.dispersedPhaseVolume = (4 / 3) * Math.PI * Math.pow(dropletRadius * 1e-6, 3);
            
        } else if (dynamics.flowRegime === 'jetting') {
            const jetLength = dynamics.jetLength;
            const startX = this.orificeX + this.orificeWidth / 2;
            const endX = startX + jetLength;
            
            for (let i = 0; i < n_points; i++) {
                const t = i / (n_points - 1);
                const x = startX + t * jetLength;
                const widthFactor = 1 - 0.3 * t;
                const oscillation = Math.sin(this.timeStep * 0.2 + t * 5) * (2 + t * 3);
                const y_upper = this.orificeY - (w_o * widthFactor) / 2 + oscillation;
                const y_lower = this.orificeY + (w_o * widthFactor) / 2 + oscillation;
                
                this.interfacePoints.push({ x, y: y_upper, side: 'upper', t });
                this.interfacePoints.push({ x, y: y_lower, side: 'lower', t });
            }
            
            this.dispersedPhaseVolume = Math.PI * Math.pow(w_o / 2 * 1e-6, 2) * jetLength * 1e-6;
        }
        
        this.calculateForceBalance(dynamics);
    }

    calculateForceBalance(dynamics) {
        const { Ca, We, lambda, v_d, v_c } = dynamics.dimensionless;
        const gamma = dynamics.params.interfacial_tension * 1e-3;
        const w_o = dynamics.params.orifice_width * 1e-6;
        const mu_c = dynamics.params.continuous_viscosity * 1e-3;
        
        this.interfaceTensionForce = gamma * w_o;
        this.viscousDragForce = mu_c * v_c * w_o * (1 + lambda * 0.5);
        this.inertialForce = 1000 * v_d * v_d * w_o * w_o;
    }

    getForceBalance() {
        const total = this.interfaceTensionForce + this.viscousDragForce + this.inertialForce;
        return {
            tension: this.interfaceTensionForce,
            viscous: this.viscousDragForce,
            inertial: this.inertialForce,
            tension_ratio: this.interfaceTensionForce / total,
            viscous_ratio: this.viscousDragForce / total,
            inertial_ratio: this.inertialForce / total
        };
    }

    getInterfaceShape() {
        return {
            points: [...this.interfacePoints],
            neck: [...this.neckPoints],
            volume: this.dispersedPhaseVolume
        };
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { DropletDynamics, InterfaceTracker };
}
