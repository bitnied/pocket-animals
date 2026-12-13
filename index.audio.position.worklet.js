// Versão otimizada do godot.audio.position.worklet.js para Web/iPadOS.
// Evita o congestionamento da fila de mensagens (375 postMessage/s por som)
// e só reporta posição quando há áudio ativo, reduzindo a latência acumulada.
class GodotPositionReportingProcessor extends AudioWorkletProcessor {
	static get parameterDescriptors() {
		return [
			{
				name: 'reset',
				defaultValue: 0,
				minValue: 0,
				maxValue: 1,
				automationRate: 'k-rate',
			},
		];
	}

	constructor(...args) {
		super(...args);
		this.position = 0;
		this.quantaSincePost = 0;
		this.lastPosted = -1;
		this.port.onmessage = (event) => {
			if (event && event.data && event.data.type === 'clear') {
				this.position = 0;
				this.quantaSincePost = 0;
				this.lastPosted = 0;
			}
		};
	}

	process(inputs, _outputs, parameters) {
		if (parameters['reset'][0] > 0) {
			this.position = 0;
			this.quantaSincePost = 0;
			this.lastPosted = -1;
		}

		if (inputs.length > 0) {
			const input = inputs[0];
			if (input.length > 0 && input[0].length > 0) {
				const channel = input[0];
				let active = false;
				for (let i = 0; i < channel.length; i += 8) {
					if (channel[i] !== 0) {
						active = true;
						break;
					}
				}
				if (active) {
					this.position += channel.length;
					this.quantaSincePost += 1;
					// Reporta a ~15 Hz (a cada 24 blocos de 128 amostras) em vez de 375 Hz.
					if (this.quantaSincePost >= 24 && this.position !== this.lastPosted) {
						this.quantaSincePost = 0;
						this.lastPosted = this.position;
						this.port.postMessage({ type: 'position', data: this.position });
					}
				}
			}
		}

		return true;
	}
}

registerProcessor('godot-position-reporting-processor', GodotPositionReportingProcessor);
