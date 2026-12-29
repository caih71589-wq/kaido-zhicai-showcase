export function ArchDiagramSvg({
  variant = 'traffic-arch',
}: {
  variant?: 'traffic-arch' | 'dual-active';
}) {
  if (variant === 'dual-active') {
    return (
      <figure className="bw-diagram">
        <div className="bw-diagram-head">
          <span className="eyebrow">FIG 4.2 · ACTIVE-ACTIVE DISASTER RECOVERY TOPOLOGY</span>
          <span className="bw-diagram-badge mono">RPO = 0 · RTO &lt; 30s</span>
        </div>
        <svg
          viewBox="0 0 760 360"
          className="bw-diagram-svg"
          role="img"
          aria-label="系统高可用双活容灾拓扑图"
        >
          <defs>
            <marker
              id="bw-arrow-ink-da"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--ink)" />
            </marker>
            <marker
              id="bw-arrow-seal-da"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--seal)" />
            </marker>
          </defs>

          {/* 宣纸底纹网格 */}
          <rect x="0" y="0" width="760" height="360" fill="var(--card)" />
          <path
            d="M0 90 H760 M0 180 H760 M0 270 H760 M190 0 V360 M380 0 V360 M570 0 V360"
            stroke="var(--line)"
            strokeWidth="1"
            strokeDasharray="2 4"
          />

          {/* 顶部：全域流量调度 */}
          <rect
            x="210"
            y="16"
            width="340"
            height="46"
            fill="var(--paper)"
            stroke="var(--ink)"
            strokeWidth="1"
          />
          <text
            x="380"
            y="36"
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="13"
            fontWeight="700"
            fontFamily="var(--f-display)"
          >
            全域流量智能调度层（GSLB + 双活 BGP 入口）
          </text>
          <text
            x="380"
            y="53"
            textAnchor="middle"
            fill="var(--ink-2)"
            fontSize="10"
            fontFamily="var(--f-mono)"
          >
            DNS 健康探测 500ms · 流量权重 50% / 50% 动态漂移
          </text>

          {/* 调度连线至左右双活负载均衡 */}
          <path
            d="M 295 62 V 82 H 190 V 98"
            fill="none"
            stroke="var(--ink)"
            strokeWidth="1"
            markerEnd="url(#bw-arrow-ink-da)"
          />
          <path
            d="M 465 62 V 82 H 570 V 98"
            fill="none"
            stroke="var(--ink)"
            strokeWidth="1"
            markerEnd="url(#bw-arrow-ink-da)"
          />

          {/* 左侧：主生产中心 */}
          <rect
            x="28"
            y="96"
            width="324"
            height="208"
            fill="var(--paper-2)"
            fillOpacity="0.45"
            stroke="var(--ink)"
            strokeWidth="1"
          />
          <rect x="28" y="96" width="324" height="24" fill="var(--ink)" />
          <text
            x="40"
            y="112"
            fill="var(--paper)"
            fontSize="11"
            fontWeight="700"
            fontFamily="var(--f-display)"
          >
            主生产中心 · 政务云 A 区（Active）
          </text>
          <text
            x="340"
            y="112"
            textAnchor="end"
            fill="var(--paper)"
            fontSize="10"
            fontFamily="var(--f-mono)"
          >
            AZ-01
          </text>

          {/* 主中心内部节点 */}
          <rect
            x="46"
            y="132"
            width="288"
            height="34"
            fill="var(--card)"
            stroke="var(--ink)"
            strokeWidth="1"
          />
          <text
            x="190"
            y="153"
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="11.5"
            fontFamily="var(--f-body)"
          >
            双活负载均衡集群（SLB + WAF 防护）
          </text>

          <path
            d="M 190 166 V 182"
            fill="none"
            stroke="var(--ink)"
            strokeWidth="1"
            markerEnd="url(#bw-arrow-ink-da)"
          />

          <rect
            x="46"
            y="184"
            width="288"
            height="42"
            fill="var(--card)"
            stroke="var(--ink)"
            strokeWidth="1"
          />
          <text
            x="190"
            y="202"
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="11.5"
            fontWeight="700"
            fontFamily="var(--f-body)"
          >
            无状态微服务与 AI 推理集群（K8s）
          </text>
          <text
            x="190"
            y="218"
            textAnchor="middle"
            fill="var(--ink-2)"
            fontSize="10"
            fontFamily="var(--f-mono)"
          >
            POD × 64 · CPU/GPU 弹性扩缩容 ≤ 15s
          </text>

          <path
            d="M 190 226 V 242"
            fill="none"
            stroke="var(--ink)"
            strokeWidth="1"
            markerEnd="url(#bw-arrow-ink-da)"
          />

          <rect
            x="46"
            y="244"
            width="138"
            height="46"
            fill="var(--card)"
            stroke="var(--seal)"
            strokeWidth="1.2"
          />
          <text
            x="115"
            y="263"
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="11"
            fontWeight="700"
            fontFamily="var(--f-body)"
          >
            核心库主节点
          </text>
          <text
            x="115"
            y="279"
            textAnchor="middle"
            fill="var(--seal)"
            fontSize="9.5"
            fontFamily="var(--f-mono)"
          >
            Primary DB · RW
          </text>

          <rect
            x="196"
            y="244"
            width="138"
            height="46"
            fill="var(--card)"
            stroke="var(--ink)"
            strokeWidth="1"
          />
          <text
            x="265"
            y="263"
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="11"
            fontFamily="var(--f-body)"
          >
            高速缓存与对象存储
          </text>
          <text
            x="265"
            y="279"
            textAnchor="middle"
            fill="var(--ink-2)"
            fontSize="9.5"
            fontFamily="var(--f-mono)"
          >
            Redis Cluster · 2ms
          </text>

          {/* 右侧：同城灾备中心 */}
          <rect
            x="408"
            y="96"
            width="324"
            height="208"
            fill="var(--paper-2)"
            fillOpacity="0.45"
            stroke="var(--ink)"
            strokeWidth="1"
          />
          <rect x="408" y="96" width="324" height="24" fill="var(--ink-2)" />
          <text
            x="420"
            y="112"
            fill="var(--paper)"
            fontSize="11"
            fontWeight="700"
            fontFamily="var(--f-display)"
          >
            同城灾备中心 · 政务云 B 区（Active）
          </text>
          <text
            x="720"
            y="112"
            textAnchor="end"
            fill="var(--paper)"
            fontSize="10"
            fontFamily="var(--f-mono)"
          >
            AZ-02
          </text>

          {/* 灾备中心内部节点 */}
          <rect
            x="426"
            y="132"
            width="288"
            height="34"
            fill="var(--card)"
            stroke="var(--ink)"
            strokeWidth="1"
          />
          <text
            x="570"
            y="153"
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="11.5"
            fontFamily="var(--f-body)"
          >
            双活负载均衡集群（SLB + 自动接管）
          </text>

          <path
            d="M 570 166 V 182"
            fill="none"
            stroke="var(--ink)"
            strokeWidth="1"
            markerEnd="url(#bw-arrow-ink-da)"
          />

          <rect
            x="426"
            y="184"
            width="288"
            height="42"
            fill="var(--card)"
            stroke="var(--ink)"
            strokeWidth="1"
          />
          <text
            x="570"
            y="202"
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="11.5"
            fontWeight="700"
            fontFamily="var(--f-body)"
          >
            对等微服务与算力镜像节点（K8s）
          </text>
          <text
            x="570"
            y="218"
            textAnchor="middle"
            fill="var(--ink-2)"
            fontSize="10"
            fontFamily="var(--f-mono)"
          >
            热备编排 · 秒级接管无感切换
          </text>

          <path
            d="M 570 226 V 242"
            fill="none"
            stroke="var(--ink)"
            strokeWidth="1"
            markerEnd="url(#bw-arrow-ink-da)"
          />

          <rect
            x="426"
            y="244"
            width="138"
            height="46"
            fill="var(--card)"
            stroke="var(--seal)"
            strokeWidth="1.2"
          />
          <text
            x="495"
            y="263"
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="11"
            fontWeight="700"
            fontFamily="var(--f-body)"
          >
            核心库同步节点
          </text>
          <text
            x="495"
            y="279"
            textAnchor="middle"
            fill="var(--seal)"
            fontSize="9.5"
            fontFamily="var(--f-mono)"
          >
            Standby DB · Sync
          </text>

          <rect
            x="576"
            y="244"
            width="138"
            height="46"
            fill="var(--card)"
            stroke="var(--ink)"
            strokeWidth="1"
          />
          <text
            x="645"
            y="263"
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="11"
            fontFamily="var(--f-body)"
          >
            实时增量镜像存储
          </text>
          <text
            x="645"
            y="279"
            textAnchor="middle"
            fill="var(--ink-2)"
            fontSize="9.5"
            fontFamily="var(--f-mono)"
          >
            DWDM 光纤 &lt; 2ms
          </text>

          {/* 中间双活同步连线 */}
          <path
            d="M 334 149 H 426"
            fill="none"
            stroke="var(--ink)"
            strokeWidth="1"
            strokeDasharray="4 3"
            markerStart="url(#bw-arrow-ink-da)"
            markerEnd="url(#bw-arrow-ink-da)"
          />
          <rect x="353" y="139" width="54" height="20" fill="var(--card)" stroke="var(--line-strong)" strokeWidth="1" />
          <text x="380" y="152" textAnchor="middle" fill="var(--ink)" fontSize="9" fontFamily="var(--f-mono)">
            心跳 500ms
          </text>

          {/* 数据库强同步复制（朱线标示） */}
          <path
            d="M 184 267 H 426"
            fill="none"
            stroke="var(--seal)"
            strokeWidth="1.4"
            markerEnd="url(#bw-arrow-seal-da)"
          />
          <rect x="336" y="256" width="88" height="22" fill="var(--card)" stroke="var(--seal)" strokeWidth="1" />
          <text
            x="380"
            y="270"
            textAnchor="middle"
            fill="var(--seal)"
            fontSize="9.5"
            fontWeight="700"
            fontFamily="var(--f-mono)"
          >
            强同步 RPO=0
          </text>

          {/* 底部 SLA 指标条 */}
          <rect
            x="28"
            y="316"
            width="704"
            height="30"
            fill="var(--paper)"
            stroke="var(--ink)"
            strokeWidth="1"
          />
          <text
            x="146"
            y="335"
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="10.5"
            fontFamily="var(--f-mono)"
          >
            数据零丢失：<tspan fill="var(--seal)" fontWeight="700">RPO = 0</tspan>
          </text>
          <line x1="264" y1="322" x2="264" y2="340" stroke="var(--line-strong)" strokeWidth="1" />
          <text
            x="380"
            y="335"
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="10.5"
            fontFamily="var(--f-mono)"
          >
            业务自动切换：<tspan fill="var(--seal)" fontWeight="700">RTO &lt; 30s</tspan>
          </text>
          <line x1="496" y1="322" x2="496" y2="340" stroke="var(--line-strong)" strokeWidth="1" />
          <text
            x="614"
            y="335"
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="10.5"
            fontFamily="var(--f-mono)"
          >
            同城双活可用性：<tspan fontWeight="700">≥ 99.99%</tspan>
          </text>
        </svg>
        <figcaption className="bw-diagram-cap">
          图 4.2 系统同城双活容灾拓扑：主/备中心并发承载流量，数据库采用半同步+强日志双活复制，实现 RPO = 0、RTO &lt; 30s 连续保障。
        </figcaption>
      </figure>
    );
  }

  return (
    <figure className="bw-diagram">
      <div className="bw-diagram-head">
        <span className="eyebrow">FIG 2.1 · MICROSERVICES &amp; AI MIDDLEWARE ARCHITECTURE</span>
        <span className="bw-diagram-badge mono">端到端 SLA &lt; 200ms</span>
      </div>
      <svg
        viewBox="0 0 760 400"
        className="bw-diagram-svg"
        role="img"
        aria-label="城市智慧交通微服务与 AI 中台架构图"
      >
        <defs>
          <marker
            id="bw-arrow-ink"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--ink)" />
          </marker>
          <marker
            id="bw-arrow-seal"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--seal)" />
          </marker>
        </defs>

        {/* 宣纸底与微格线 */}
        <rect x="0" y="0" width="760" height="400" fill="var(--card)" />
        <path
          d="M0 100 H760 M0 200 H760 M0 300 H760 M190 0 V400 M380 0 V400 M570 0 V400"
          stroke="var(--line)"
          strokeWidth="1"
          strokeDasharray="2 4"
        />

        {/* 左侧竖向安全总线 */}
        <rect
          x="16"
          y="18"
          width="52"
          height="364"
          fill="var(--paper)"
          stroke="var(--ink)"
          strokeWidth="1"
        />
        <text
          x="42"
          y="196"
          textAnchor="middle"
          fill="var(--ink)"
          fontSize="11.5"
          fontWeight="700"
          fontFamily="var(--f-display)"
          style={{ writingMode: 'vertical-rl', letterSpacing: '0.18em' }}
        >
          国密传输与等保三级安全治理域
        </text>
        <text
          x="42"
          y="356"
          textAnchor="middle"
          fill="var(--seal)"
          fontSize="9.5"
          fontFamily="var(--f-mono)"
        >
          SM4
        </text>

        {/* 第四层（顶部）：综合指挥应用层 */}
        <rect
          x="84"
          y="18"
          width="660"
          height="74"
          fill="var(--paper-2)"
          fillOpacity="0.4"
          stroke="var(--ink)"
          strokeWidth="1"
        />
        <text
          x="98"
          y="38"
          fill="var(--ink)"
          fontSize="12"
          fontWeight="700"
          fontFamily="var(--f-display)"
        >
          04 · 综合指挥应用层
        </text>
        <text
          x="732"
          y="38"
          textAnchor="end"
          fill="var(--ink-2)"
          fontSize="10"
          fontFamily="var(--f-mono)"
        >
          统一网关 QPS ≥ 12,000 · 可用性 99.99%
        </text>

        {[
          { x: 98, label: '全域信号自适应调度', sub: '绿波带动态寻优' },
          { x: 258, label: '交通事件闭环处置', sub: '秒级警情联动' },
          { x: 418, label: '路网拥堵态势一张图', sub: '60fps 矢量渲染' },
          { x: 578, label: '勤务决策与辅助研判', sub: 'OpenAPI 开放总线' },
        ].map((box) => (
          <g key={box.label}>
            <rect
              x={box.x}
              y="46"
              width="150"
              height="38"
              fill="var(--card)"
              stroke="var(--ink)"
              strokeWidth="1"
            />
            <text
              x={box.x + 75}
              y="62"
              textAnchor="middle"
              fill="var(--ink)"
              fontSize="11"
              fontWeight="500"
              fontFamily="var(--f-body)"
            >
              {box.label}
            </text>
            <text
              x={box.x + 75}
              y="76"
              textAnchor="middle"
              fill="var(--ink-3)"
              fontSize="9.5"
              fontFamily="var(--f-mono)"
            >
              {box.sub}
            </text>
          </g>
        ))}

        {/* 连接箭头：AI 中台 -> 应用层 */}
        <path d="M 215 112 V 92" fill="none" stroke="var(--ink)" strokeWidth="1" markerEnd="url(#bw-arrow-ink)" />
        <path d="M 414 112 V 92" fill="none" stroke="var(--seal)" strokeWidth="1.2" markerEnd="url(#bw-arrow-seal)" />
        <path d="M 615 112 V 92" fill="none" stroke="var(--ink)" strokeWidth="1" markerEnd="url(#bw-arrow-ink)" />

        {/* 第三层：AI 视觉推理中台（朱线重点层） */}
        <rect
          x="84"
          y="112"
          width="660"
          height="82"
          fill="var(--seal-bg)"
          stroke="var(--seal)"
          strokeWidth="1.2"
        />
        <text
          x="98"
          y="132"
          fill="var(--seal)"
          fontSize="12"
          fontWeight="700"
          fontFamily="var(--f-display)"
        >
          03 · AI 视觉推理与大模型认知中台
        </text>
        <text
          x="732"
          y="132"
          textAnchor="end"
          fill="var(--seal)"
          fontSize="10"
          fontWeight="700"
          fontFamily="var(--f-mono)"
        >
          单帧推理 ≤ 45ms · 事件检出率 ≥ 98.6%
        </text>

        {[
          { x: 98, label: '多模态视频结构化引擎', sub: 'TensorRT FP16 · 18ms' },
          { x: 312, label: '雷视融合目标重识别', sub: '跨镜追踪 ReID · 24ms' },
          { x: 526, label: '交通违章与异常态势模型', sub: '68 类场景 · 零误报抑制' },
        ].map((box) => (
          <g key={box.label}>
            <rect
              x={box.x}
              y="142"
              width="202"
              height="42"
              fill="var(--card)"
              stroke="var(--ink)"
              strokeWidth="1"
            />
            <text
              x={box.x + 101}
              y="159"
              textAnchor="middle"
              fill="var(--ink)"
              fontSize="11.5"
              fontWeight="700"
              fontFamily="var(--f-body)"
            >
              {box.label}
            </text>
            <text
              x={box.x + 101}
              y="175"
              textAnchor="middle"
              fill="var(--seal)"
              fontSize="9.5"
              fontFamily="var(--f-mono)"
            >
              {box.sub}
            </text>
          </g>
        ))}

        {/* 连接箭头：流计算层 -> AI 中台 */}
        <path d="M 215 214 V 194" fill="none" stroke="var(--ink)" strokeWidth="1" markerEnd="url(#bw-arrow-ink)" />
        <path d="M 414 214 V 194" fill="none" stroke="var(--seal)" strokeWidth="1.2" markerEnd="url(#bw-arrow-seal)" />
        <path d="M 615 214 V 194" fill="none" stroke="var(--ink)" strokeWidth="1" markerEnd="url(#bw-arrow-ink)" />

        {/* 第二层：实时流计算层 */}
        <rect
          x="84"
          y="214"
          width="660"
          height="78"
          fill="var(--paper-2)"
          fillOpacity="0.4"
          stroke="var(--ink)"
          strokeWidth="1"
        />
        <text
          x="98"
          y="234"
          fill="var(--ink)"
          fontSize="12"
          fontWeight="700"
          fontFamily="var(--f-display)"
        >
          02 · 实时流计算与微服务总线层
        </text>
        <text
          x="732"
          y="234"
          textAnchor="end"
          fill="var(--ink-2)"
          fontSize="10"
          fontFamily="var(--f-mono)"
        >
          窗口计算 P99 &lt; 120ms · 百万 TPS 吞吐
        </text>

        {[
          { x: 98, label: 'Kafka 高吞吐消息总线', sub: '零拷贝分片 · 15ms' },
          { x: 312, label: 'Flink 实时流窗口计算', sub: '轨迹聚合 · P99 < 85ms' },
          { x: 526, label: 'SpringCloud 微服务网格', sub: '熔断降级 < 10ms' },
        ].map((box) => (
          <g key={box.label}>
            <rect
              x={box.x}
              y="242"
              width="202"
              height="40"
              fill="var(--card)"
              stroke="var(--ink)"
              strokeWidth="1"
            />
            <text
              x={box.x + 101}
              y="259"
              textAnchor="middle"
              fill="var(--ink)"
              fontSize="11.5"
              fontWeight="500"
              fontFamily="var(--f-body)"
            >
              {box.label}
            </text>
            <text
              x={box.x + 101}
              y="274"
              textAnchor="middle"
              fill="var(--ink-2)"
              fontSize="9.5"
              fontFamily="var(--f-mono)"
            >
              {box.sub}
            </text>
          </g>
        ))}

        {/* 连接箭头：感知接入层 -> 流计算层 */}
        <path d="M 215 312 V 292" fill="none" stroke="var(--ink)" strokeWidth="1" markerEnd="url(#bw-arrow-ink)" />
        <path d="M 414 312 V 292" fill="none" stroke="var(--ink)" strokeWidth="1" markerEnd="url(#bw-arrow-ink)" />
        <path d="M 615 312 V 292" fill="none" stroke="var(--ink)" strokeWidth="1" markerEnd="url(#bw-arrow-ink)" />

        {/* 第一层（底部）：感知接入层 */}
        <rect
          x="84"
          y="312"
          width="660"
          height="70"
          fill="var(--paper)"
          stroke="var(--ink)"
          strokeWidth="1"
        />
        <text
          x="98"
          y="332"
          fill="var(--ink)"
          fontSize="12"
          fontWeight="700"
          fontFamily="var(--f-display)"
        >
          01 · 全域物联感知接入层
        </text>
        <text
          x="732"
          y="332"
          textAnchor="end"
          fill="var(--ink-2)"
          fontSize="10"
          fontFamily="var(--f-mono)"
        >
          接入延迟 ≤ 18ms · 支持 100,000+ 路并发
        </text>

        {[
          { x: 98, label: '高清视频与电警卡口', sub: 'GB/T 28181 · 12ms' },
          { x: 258, label: '毫米波雷达与地磁', sub: 'MQTT 异步 · 8ms' },
          { x: 418, label: '路口信控信号机群', sub: '国标协议 · 15ms' },
          { x: 578, label: '路侧边缘计算盒', sub: '云边协同 · 18ms' },
        ].map((box) => (
          <g key={box.label}>
            <rect
              x={box.x}
              y="340"
              width="150"
              height="34"
              fill="var(--card)"
              stroke="var(--ink)"
              strokeWidth="1"
            />
            <text
              x={box.x + 75}
              y="355"
              textAnchor="middle"
              fill="var(--ink)"
              fontSize="10.5"
              fontFamily="var(--f-body)"
            >
              {box.label}
            </text>
            <text
              x={box.x + 75}
              y="368"
              textAnchor="middle"
              fill="var(--ink-3)"
              fontSize="9"
              fontFamily="var(--f-mono)"
            >
              {box.sub}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="bw-diagram-cap">
        图 2.1 智慧交通微服务与 AI 中台总体架构：端到端链路延迟稳定控制在 200ms 以内，支持十万级感知路网弹性接入与推理加速。
      </figcaption>
    </figure>
  );
}
