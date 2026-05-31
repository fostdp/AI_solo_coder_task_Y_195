const express = require('express');
const cors = require('cors');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static('public'));

const db = new sqlite3.Database('./microreactor.db', (err) => {
  if (err) {
    console.error('数据库连接失败:', err.message);
  } else {
    console.log('已连接到SQLite数据库');
  }
});

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS fluid_params (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      continuous_flow_rate REAL NOT NULL,
      dispersed_flow_rate REAL NOT NULL,
      continuous_viscosity REAL NOT NULL,
      dispersed_viscosity REAL NOT NULL,
      interfacial_tension REAL NOT NULL,
      channel_width REAL NOT NULL,
      orifice_width REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS droplet_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      params_id INTEGER,
      droplet_size REAL NOT NULL,
      generation_frequency REAL NOT NULL,
      timestamp REAL NOT NULL,
      droplet_count INTEGER NOT NULL,
      snapshot_data TEXT,
      size_mean REAL,
      size_std REAL,
      size_cv REAL,
      size_min REAL,
      size_max REAL,
      size_distribution TEXT,
      flow_regime TEXT,
      regime_confidence REAL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (params_id) REFERENCES fluid_params(id)
    )
  `);

  db.run(`ALTER TABLE droplet_snapshots ADD COLUMN size_mean REAL`, () => {});
  db.run(`ALTER TABLE droplet_snapshots ADD COLUMN size_std REAL`, () => {});
  db.run(`ALTER TABLE droplet_snapshots ADD COLUMN size_cv REAL`, () => {});
  db.run(`ALTER TABLE droplet_snapshots ADD COLUMN size_min REAL`, () => {});
  db.run(`ALTER TABLE droplet_snapshots ADD COLUMN size_max REAL`, () => {});
  db.run(`ALTER TABLE droplet_snapshots ADD COLUMN size_distribution TEXT`, () => {});
  db.run(`ALTER TABLE droplet_snapshots ADD COLUMN flow_regime TEXT`, () => {});
  db.run(`ALTER TABLE droplet_snapshots ADD COLUMN regime_confidence REAL`, () => {});
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/api/params', (req, res) => {
  db.all('SELECT * FROM fluid_params ORDER BY created_at DESC LIMIT 10', [], (err, params) => {
    if (err) {
      res.status(500).json({ error: err.message });
    } else {
      res.json(params);
    }
  });
});

app.post('/api/params', (req, res) => {
  const {
    continuous_flow_rate,
    dispersed_flow_rate,
    continuous_viscosity,
    dispersed_viscosity,
    interfacial_tension,
    channel_width,
    orifice_width
  } = req.body;

  const sql = `
    INSERT INTO fluid_params (
      continuous_flow_rate, dispersed_flow_rate,
      continuous_viscosity, dispersed_viscosity,
      interfacial_tension, channel_width, orifice_width
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `;

  db.run(sql, [
    continuous_flow_rate, dispersed_flow_rate,
    continuous_viscosity, dispersed_viscosity,
    interfacial_tension, channel_width, orifice_width
  ], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
    } else {
      res.json({ id: this.lastID });
    }
  });
});

app.get('/api/snapshots', (req, res) => {
  const sql = `
    SELECT ds.*, fp.continuous_flow_rate, fp.dispersed_flow_rate
    FROM droplet_snapshots ds
    LEFT JOIN fluid_params fp ON ds.params_id = fp.id
    ORDER BY ds.created_at DESC
    LIMIT 50
  `;

  db.all(sql, [], (err, snapshots) => {
    if (err) {
      res.status(500).json({ error: err.message });
    } else {
      res.json(snapshots);
    }
  });
});

app.post('/api/snapshots', (req, res) => {
  const {
    params_id,
    droplet_size,
    generation_frequency,
    timestamp,
    droplet_count,
    snapshot_data,
    size_mean,
    size_std,
    size_cv,
    size_min,
    size_max,
    size_distribution,
    flow_regime,
    regime_confidence
  } = req.body;

  const sql = `
    INSERT INTO droplet_snapshots (
      params_id, droplet_size, generation_frequency,
      timestamp, droplet_count, snapshot_data,
      size_mean, size_std, size_cv, size_min, size_max,
      size_distribution, flow_regime, regime_confidence
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  db.run(sql, [
    params_id || null,
    droplet_size,
    generation_frequency,
    timestamp,
    droplet_count,
    snapshot_data || null,
    size_mean || null,
    size_std || null,
    size_cv || null,
    size_min || null,
    size_max || null,
    size_distribution || null,
    flow_regime || null,
    regime_confidence || null
  ], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
    } else {
      res.json({ id: this.lastID });
    }
  });
});

app.delete('/api/snapshots/:id', (req, res) => {
  db.run('DELETE FROM droplet_snapshots WHERE id = ?', [req.params.id], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
    } else {
      res.json({ success: true });
    }
  });
});

app.get('/api/statistics/auto', (req, res) => {
  const { limit = 100, flow_regime = null } = req.query;
  
  let sql = `
    SELECT 
      COUNT(*) as total_count,
      AVG(ds.droplet_size) as avg_size,
      MIN(ds.droplet_size) as min_size,
      MAX(ds.droplet_size) as max_size,
      AVG(ds.generation_frequency) as avg_frequency,
      AVG(ds.size_mean) as size_mean,
      AVG(ds.size_std) as size_std,
      AVG(ds.size_cv) as size_cv,
      AVG(ds.regime_confidence) as avg_confidence,
      ds.flow_regime
    FROM droplet_snapshots ds
    WHERE ds.droplet_size IS NOT NULL
  `;
  
  const params = [];
  if (flow_regime) {
    sql += ' AND ds.flow_regime = ?';
    params.push(flow_regime);
  }
  
  sql += ` GROUP BY ds.flow_regime ORDER BY total_count DESC LIMIT ?`;
  params.push(parseInt(limit));
  
  db.all(sql, params, (err, regimeStats) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    
    const detailSql = `
      SELECT 
        ds.droplet_size,
        ds.generation_frequency,
        ds.size_mean,
        ds.size_std,
        ds.size_cv,
        ds.size_min,
        ds.size_max,
        ds.flow_regime,
        ds.regime_confidence,
        fp.continuous_flow_rate,
        fp.dispersed_flow_rate,
        fp.continuous_viscosity,
        fp.dispersed_viscosity,
        fp.interfacial_tension,
        fp.channel_width,
        fp.orifice_width,
        ds.created_at
      FROM droplet_snapshots ds
      LEFT JOIN fluid_params fp ON ds.params_id = fp.id
      WHERE ds.droplet_size IS NOT NULL
      ORDER BY ds.created_at DESC
      LIMIT ?
    `;
    
    db.all(detailSql, [parseInt(limit)], (err, details) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      
      if (details.length === 0) {
        res.json({
          total_snapshots: 0,
          regime_statistics: [],
          size_distribution: [],
          frequency_distribution: [],
          details: [],
          process_capability: null
        });
        return;
      }
      
      const sizes = details.map(d => d.droplet_size).filter(s => s != null);
      const frequencies = details.map(d => d.generation_frequency).filter(f => f != null);
      
      const sizeDist = calculateDistribution(sizes, 15);
      const freqDist = calculateDistribution(frequencies, 15);
      
      const overallMean = sizes.reduce((a, b) => a + b, 0) / sizes.length;
      const overallStd = Math.sqrt(sizes.reduce((sum, s) => sum + Math.pow(s - overallMean, 2), 0) / (sizes.length - 1 || 1));
      const overallCv = overallMean > 0 ? (overallStd / overallMean) * 100 : 0;
      
      let pK = null;
      const validCv = details.filter(d => d.size_cv != null);
      if (validCv.length > 0) {
        const avgCv = validCv.reduce((sum, d) => sum + d.size_cv, 0) / validCv.length;
        if (avgCv > 0) {
          pK = (1 / (6 * avgCv / 100)).toFixed(2);
        }
      }
      
      res.json({
        total_snapshots: details.length,
        overall: {
          mean_size: overallMean,
          std_size: overallStd,
          cv_size: overallCv,
          mean_frequency: frequencies.reduce((a, b) => a + b, 0) / frequencies.length,
          process_k: pK
        },
        regime_statistics: regimeStats,
        size_distribution: sizeDist,
        frequency_distribution: freqDist,
        details: details
      });
    });
  });
});

app.post('/api/recommendation', (req, res) => {
  const {
    target_size,
    target_cv = 3,
    preferred_regime = 'dripping',
    constraint_max_flow_c = 300,
    constraint_max_flow_d = 200,
    channel_width = 100,
    orifice_width = 50,
    continuous_viscosity = 1.0,
    interfacial_tension = 10
  } = req.body;
  
  if (!target_size || target_size <= 0) {
    res.status(400).json({ error: '请提供有效的目标液滴尺寸' });
    return;
  }
  
  const candidates = [];
  const flowRatesC = [10, 15, 20, 30, 40, 50, 60, 80, 100, 150, 200, 250, 300];
  const flowRatesD = [2, 5, 8, 10, 15, 20, 25, 30, 40, 50, 80, 100, 150, 200];
  const viscositiesD = [1.0, 2.0, 3.0, 5.0, 8.0, 10.0, 15.0, 20.0];
  
  const w_o = orifice_width;
  const w_c = channel_width;
  const mu_c = continuous_viscosity;
  const gamma = interfacial_tension;
  const rho = 1000;
  const h = 50e-6;
  
  for (const Qc of flowRatesC) {
    if (Qc > constraint_max_flow_c) continue;
    for (const Qd of flowRatesD) {
      if (Qd > constraint_max_flow_d) continue;
      if (Qd >= Qc) continue;
      
      const A_c = w_c * 1e-6 * h;
      const A_o = w_o * 1e-6 * h;
      const v_c = (Qc * 1e-9 / 60) / A_c;
      const v_d = (Qd * 1e-9 / 60) / A_o;
      
      const Ca = (mu_c * 1e-3 * v_c) / (gamma * 1e-3);
      const We = (rho * v_d * v_d * w_o * 1e-6) / (gamma * 1e-3);
      const phi = Qd / Qc;
      
      for (const mu_d of viscositiesD) {
        const lambda = mu_d / mu_c;
        
        let flowRegime;
        let regimeConfidence;
        if (We > 10 && lambda > 2) {
          flowRegime = 'threading';
          regimeConfidence = 0.7;
        } else if (We > 3 || (Ca > 0.3 && We > 1)) {
          flowRegime = 'jetting';
          regimeConfidence = Math.min((We - 3) / 2 + 0.5, 1.0);
        } else {
          flowRegime = 'dripping';
          regimeConfidence = Math.max(1 - (We / 3), 1 - (Ca / 0.3));
        }
        
        if (preferred_regime) {
          if (preferred_regime === 'jetting' && 
              (flowRegime === 'jetting' || flowRegime === 'threading')) {
          } else if (flowRegime !== preferred_regime) {
            continue;
          }
        }
        
        let d_d;
        if (flowRegime === 'dripping') {
          d_d = w_o * (1.0 + 0.84 * Math.pow(phi, 0.52) *
                 Math.pow(lambda, 0.28) * Math.pow(Ca, -0.32));
        } else if (flowRegime === 'jetting') {
          d_d = w_o * Math.pow(phi, 0.5) * Math.pow(1 + lambda, 0.15) *
                Math.pow(Ca, 0.15) * 1.2;
        } else {
          d_d = w_o * Math.pow(phi, 0.6) * Math.pow(lambda, 0.1) *
                Math.pow(Ca, -0.1) * 2.0;
        }
        
        const min_size = w_o * 0.6;
        const max_size = w_c * 2.5;
        d_d = Math.min(Math.max(d_d, min_size), max_size);
        
        const Qd_m3s = Qd * 1e-9 / 60;
        const d_m = d_d * 1e-6;
        const V_droplet = (4 / 3) * Math.PI * Math.pow(d_m / 2, 3);
        let frequency = Qd_m3s / V_droplet;
        
        if (!isFinite(frequency) || frequency <= 0) {
          frequency = Math.max(Qd / (d_d * 0.1), 0.1);
        }
        
        let cv;
        if (flowRegime === 'dripping') {
          cv = 1 + 2 * (1 - Math.exp(-lambda / 5)) + Ca * 10;
        } else if (flowRegime === 'jetting') {
          cv = 3 + 5 * Math.max(0, We - 3);
        } else {
          cv = 8 + 3 * lambda;
        }
        cv = Math.min(cv, 30);
        
        const sizeError = Math.abs(d_d - target_size) / target_size;
        const cvError = Math.abs(cv - target_cv) / target_cv;
        const regimeBonus = flowRegime === preferred_regime ? 0 : 0.3;
        const totalScore = sizeError * 0.6 + cvError * 0.3 + regimeBonus * 0.1;
        
        if (cv <= target_cv * 1.5 && d_d >= min_size && d_d <= max_size) {
          candidates.push({
            params: {
              continuous_flow_rate: Qc,
              dispersed_flow_rate: Qd,
              continuous_viscosity: mu_c,
              dispersed_viscosity: mu_d,
              interfacial_tension: gamma,
              channel_width: w_c,
              orifice_width: w_o
            },
            predicted: {
              droplet_size: d_d,
              generation_frequency: frequency,
              size_cv: cv,
              flow_regime: flowRegime,
              regime_confidence: regimeConfidence,
              Ca: Ca,
              We: We,
              lambda: lambda,
              phi: phi
            },
            scores: {
              size_error: sizeError,
              cv_error: cvError,
              total_score: totalScore
            }
          });
        }
      }
    }
  }
  
  candidates.sort((a, b) => a.scores.total_score - b.scores.total_score);
  
  const topCandidates = candidates.slice(0, 10);
  
  const explanation = generateRecommendationExplanation(
    target_size, target_cv, preferred_regime, topCandidates
  );
  
  res.json({
    target: {
      target_size,
      target_cv,
      preferred_regime
    },
    total_candidates_found: candidates.length,
    recommendations: topCandidates,
    explanation: explanation
  });
});

function calculateDistribution(data, binCount) {
  if (data.length === 0) return [];
  
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const binWidth = range / binCount;
  
  const bins = [];
  for (let i = 0; i < binCount; i++) {
    bins.push({
      min: min + i * binWidth,
      max: min + (i + 1) * binWidth,
      mid: min + (i + 0.5) * binWidth,
      count: 0
    });
  }
  
  data.forEach(val => {
    let idx = Math.floor((val - min) / binWidth);
    idx = Math.min(Math.max(idx, 0), binCount - 1);
    bins[idx].count++;
  });
  
  return bins.map(b => ({
    ...b,
    ratio: b.count / data.length
  }));
}

function generateRecommendationExplanation(targetSize, targetCv, preferredRegime, candidates) {
  if (candidates.length === 0) {
    return {
      summary: '未找到满足条件的参数组合，请放宽约束条件。',
      tips: [
        '尝试增大目标CV值',
        '尝试增加最大流量约束',
        '尝试不指定流型偏好'
      ]
    };
  }
  
  const best = candidates[0];
  const regimeLabels = { dripping: '滴流', jetting: '喷射流', threading: '串流' };
  
  const summary = `找到 ${candidates.length} 组候选参数。最佳方案：${best.params.continuous_flow_rate}μL/min 连续相 + ${best.params.dispersed_flow_rate}μL/min 分散相，预测液滴尺寸 ${best.predicted.droplet_size.toFixed(1)}μm（目标 ${targetSize}μm，误差 ${(best.scores.size_error * 100).toFixed(1)}%），CV ${best.predicted.size_cv.toFixed(1)}%（目标 ≤ ${targetCv}%）。`;
  
  const tips = [];
  
  if (best.predicted.flow_regime !== preferredRegime) {
    tips.push(`当前最佳方案流型为${regimeLabels[best.predicted.flow_regime]}，与您偏好的${regimeLabels[preferredRegime]}不同，可考虑调整界面张力或粘度。`);
  }
  
  if (best.predicted.Ca < 0.01) {
    tips.push('毛细管数Ca较低，液滴生成稳定性较好，但频率较低。');
  } else if (best.predicted.Ca > 0.3) {
    tips.push('毛细管数Ca较高，注意可能发生流型转变。');
  }
  
  if (best.predicted.We > 3 && best.predicted.flow_regime === 'dripping') {
    tips.push('Weber数接近jetting阈值，可考虑降低分散相流量以维持滴流模式。');
  }
  
  if (best.predicted.size_cv > targetCv) {
    tips.push('当前CV略高于目标值，可考虑提高粘度比或降低界面张力。');
  }
  
  tips.push(`流量比 φ=${best.predicted.phi.toFixed(3)}，粘度比 λ=${best.predicted.lambda.toFixed(2)}，处于${regimeLabels[best.predicted.flow_regime]}的稳定工作区间（置信度 ${(best.predicted.regime_confidence * 100).toFixed(0)}%）。`);
  
  return { summary, tips };
}

const server = app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`端口${PORT}被占用，尝试使用其他端口...`);
    server.listen(0);
  }
});

server.on('listening', () => {
  const actualPort = server.address().port;
  if (actualPort !== PORT) {
    console.log(`服务器实际运行在 http://localhost:${actualPort}`);
  }
});
