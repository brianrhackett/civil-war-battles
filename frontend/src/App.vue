<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const selectedYear = ref('')
const selectedResult = ref('')
const battles = ref([])
const markers = []

const selectedBattleType = ref('')
const selectedCampaign = ref('')
const selectedTheater = ref('')

const campaigns = ref([])
const theaters = ref([])

const timelineStart = new Date(1861, 3, 1)
const timelineEnd = new Date(1865, 4, 1)

const selectedBattle = ref(null)
const battleLoading = ref(false)

const totalMonths =
	(timelineEnd.getFullYear() - timelineStart.getFullYear()) * 12 +
	(timelineEnd.getMonth() - timelineStart.getMonth())

const startMonth = ref(0)
const endMonth = ref(totalMonths)

const mapElement = ref(null)
const infoContainer = ref(null)

const startPercent = computed(() => {
	return (startMonth.value / totalMonths) * 100
})

const endPercent = computed(() => {
	return (endMonth.value / totalMonths) * 100
})

let map = null

async function loadCampaigns() {
	const response = await fetch('/api/campaigns')
	campaigns.value = await response.json()
}

const filteredCampaigns = computed(() => {
	if (!selectedTheater.value) {
		return campaigns.value
	}

	return campaigns.value.filter(campaign => {
		return String(campaign.theater_id) === String(selectedTheater.value)
	})
})

function changeTheater() {
	selectedCampaign.value = ''
	loadBattles()
}

async function loadTheaters() {
	const response = await fetch('/api/theaters')
	theaters.value = await response.json()
}

function monthFromIndex(index) {
	const date = new Date(
		timelineStart.getFullYear(),
		timelineStart.getMonth() + Number(index),
		1
	)

	return date
}

function formatMonth(index) {
	return monthFromIndex(index).toLocaleDateString('en-US', {
		month: 'short',
		year: 'numeric'
	})
}

function formatApiDate(index) {
	const date = monthFromIndex(index)

	const year = date.getFullYear()
	const month = String(date.getMonth() + 1).padStart(2, '0')

	return `${year}-${month}-01`
}

function formatApiEndDate(index) {
	const date = monthFromIndex(index)

	const lastDay = new Date(
		date.getFullYear(),
		date.getMonth() + 1,
		0
	)

	const year = lastDay.getFullYear()
	const month = String(lastDay.getMonth() + 1).padStart(2, '0')
	const day = String(lastDay.getDate()).padStart(2, '0')

	return `${year}-${month}-${day}`
}

function updateStart() {
	if (startMonth.value > endMonth.value) {
		startMonth.value = endMonth.value
	}

	loadBattles()
}

function updateEnd() {
	if (endMonth.value < startMonth.value) {
		endMonth.value = startMonth.value
	}

	loadBattles()
}

function formatBattleDates(startDate, endDate) {
	const start = new Date(startDate)
	const end = new Date(endDate)

	const startMonth = start.toLocaleDateString('en-US', {
		month: 'long',
		timeZone: 'UTC'
	})

	const startDay = start.getUTCDate()
	const startYear = start.getUTCFullYear()

	if (!endDate) {
		return `${startMonth} ${startDay}, ${startYear}`
	}

	const endMonth = end.toLocaleDateString('en-US', {
		month: 'long',
		timeZone: 'UTC'
	})

	const endDay = end.getUTCDate()
	const endYear = end.getUTCFullYear()

	if (
		start.getUTCMonth() === end.getUTCMonth() &&
		startYear === endYear &&
		startDay === endDay
	) {
		return `${startMonth} ${startDay}, ${startYear}`
	}

	if (
		start.getUTCMonth() === end.getUTCMonth() &&
		startYear === endYear
	) {
		return `${startMonth} ${startDay}–${endDay}, ${startYear}`
	}

	if (startYear === endYear) {
		return `${startMonth} ${startDay} – ${endMonth} ${endDay}, ${startYear}`
	}

	return `${startMonth} ${startDay}, ${startYear} – ${endMonth} ${endDay}, ${endYear}`
}

async function loadBattles() {
	try {
		const params = new URLSearchParams()

		params.append('start_date', formatApiDate(startMonth.value))
		params.append('end_date', formatApiEndDate(endMonth.value))

		if (selectedResult.value) {
			params.append('result', selectedResult.value)
		}

		if (selectedBattleType.value) {
			params.append('battle_type', selectedBattleType.value)
		}

		if (selectedCampaign.value) {
			params.append('campaign', selectedCampaign.value)
		}

		if (selectedTheater.value) {
			params.append('theater', selectedTheater.value)
		}

		const url = params.toString()
			? `/api/battles?${params.toString()}`
			: '/api/battles'

		const response = await fetch(url)

		if (!response.ok) {
			throw new Error('Unable to load battles')
		}

		battles.value = await response.json()

		renderMarkers()
	} catch (error) {
		console.error(error)
	}
}

async function loadBattle(id) {
	try {
		battleLoading.value = true

		const response = await fetch(`/api/battles/${id}`)

		if (!response.ok) {
			throw new Error('Unable to load battle')
		}

		selectedBattle.value = await response.json()

		await nextTick()

		if (infoContainer.value) {
			const top =
				infoContainer.value.getBoundingClientRect().top +
				window.scrollY

			window.scrollTo({
				top,
				behavior: 'smooth'
			})
		}
	} catch (error) {
		console.error(error)
	} finally {
		battleLoading.value = false
	}
}

function renderMarkers() {
	markers.forEach(marker => {
		map.removeLayer(marker)
	})

	markers.length = 0

	battles.value.forEach(battle => {
		if (battle.lat == null || battle.long == null) {
			return
		}

		const marker = L.circleMarker([
			Number(battle.lat),
			Number(battle.long)
		], {
			radius: 4,
			fillColor: getMarkerColor(battle.result),
			color: '#ffffff',
			weight: 1,
			opacity: 1,
			fillOpacity: 0.85
		})
			.addTo(map)
			
		marker.on('click', () => {
			loadBattle(battle.id)
		})

		markers.push(marker)
	})

	if (markers.length > 0) {
		const group = L.featureGroup(markers)

		map.fitBounds(group.getBounds(), {
			padding: [40, 40],
			maxZoom: 9
		})
	}
}

function getMarkerColor(result) {
	switch (result?.toLowerCase()) {
		case 'union':
			return '#2563eb'

		case 'confederate':
			return '#dc2626'

		case 'inconclusive':
			return '#7c3aed'

		default:
			return '#a3a3a3'
	}
}

onMounted(() => {
	map = L.map(mapElement.value).setView([38, -88], 5)

	L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
		attribution: '&copy; OpenStreetMap contributors'
	}).addTo(map)

  loadBattles()
  loadCampaigns()
  loadTheaters()
})

onUnmounted(() => {
	if (map) {
		map.remove()
	}
})
</script>

<template>
	<div class="app">
		<header>
			<h1>Civil War Battles</h1>
			<p>Explore the battles of the American Civil War, 1861–1865.</p>
		</header>

		<div class="filters">

			<div class="timeline-filter">
				<div class="timeline-labels">
					<span>{{ formatMonth(startMonth) }}</span>
					<span>{{ formatMonth(endMonth) }}</span>
				</div>

				<div class="timeline-slider">
					<div class="timeline-track"></div>

					<div
						class="timeline-range"
						:style="{
							left: `${startPercent}%`,
							right: `${100 - endPercent}%`
						}"
					></div>

					<input
						v-model.number="startMonth"
						type="range"
						:min="0"
						:max="totalMonths"
						@input="updateStart"
					>

					<input
						v-model.number="endMonth"
						type="range"
						:min="0"
						:max="totalMonths"
						@input="updateEnd"
					>
				</div>
			</div>

			<label>
				<span>Result</span>

				<select
					v-model="selectedResult"
					@change="loadBattles"
				>
					<option value="">All results</option>
					<option value="Union">Union Victory</option>
					<option value="Confederate">Confederate Victory</option>
					<option value="Inconclusive">Inconclusive</option>
				</select>
			</label>

			<label>
				<span>Battle Type</span>

				<select
					v-model="selectedBattleType"
					@change="loadBattles"
				>
					<option value="">All battle types</option>
					<option value="10">Battle</option>
					<option value="1">Naval</option>
					<option value="2">Attack</option>
					<option value="3">Siege & Capture</option>
					<option value="4">Assault</option>
					<option value="5">Massacre</option>
					<option value="6">Demonstration</option>
					<option value="7">Engagement</option>
					<option value="8">Skirmish</option>
					<option value="9">Operation</option>
					<option value="11">Action</option>
					<option value="12">Siege</option>
					<option value="13">Naval Operations</option>
					<option value="14">Occupation</option>
					<option value="15">Advance & Siege</option>
					<option value="16">Capture</option>
					<option value="17">Recapture</option>
					<option value="18">Combat</option>
					<option value="19">Bombardment & Capture</option>
					<option value="20">Expedition</option>
					<option value="21">Bombardment</option>
				</select>
			</label>

			<label>
				<span>Campaign</span>

				<select
					v-model="selectedCampaign"
					@change="loadBattles"
				>
					<option value="">All campaigns</option>

					<option
						v-for="campaign in filteredCampaigns"
						:key="campaign.id"
						:value="campaign.id"
					>
						{{ campaign.name }}
					</option>
				</select>
			</label>

			<label>
				<span>Theater</span>

				<select
					v-model="selectedTheater"
					@change="changeTheater"
				>
					<option value="">All theaters</option>

					<option
						v-for="theater in theaters"
						:key="theater.id"
						:value="theater.id"
					>
						{{ theater.name }}
					</option>
				</select>
			</label>
		</div>

		<div class="info-and-map">
			<div ref="infoContainer" class="info-container">
				<div id="battleInfo">
					<div class="battle-details">
						<p v-if="battleLoading">
							Loading...
						</p>

						<div v-else-if="selectedBattle">
							<h2>{{ selectedBattle.name }}</h2>

							<p v-if="selectedBattle.other_names">
								<span class="gold">Also known as:</span> {{ selectedBattle.other_names }}
							</p>

							<p>
								<span class="gold">Type:</span> {{ selectedBattle.type }}
							</p>

							<p>
								<span class="gold">Dates:</span>
								{{ formatBattleDates(
									selectedBattle.start_date,
									selectedBattle.end_date
								) }}
							</p>

							<p>
								<span class="gold">Result:</span> {{ selectedBattle.results_text }}
								
							</p>

							<p v-if="selectedBattle.campaign_name">
								<span class="gold">Campaign:</span> {{ selectedBattle.campaign_name }}
							</p>

							<p v-if="selectedBattle.forces?.length">
								<span class="gold">Forces:</span> {{ selectedBattle.forces }}
							</p>

							<p v-if="selectedBattle.casualties_text">
								<span class="gold">Casualties:</span> {{ selectedBattle.casualties_text }}
							</p>

							<div v-if="selectedBattle.commanders?.length">
								<h3>Commanders</h3>

								<ul>
									<li
										v-for="commander in selectedBattle.commanders"
										:key="commander.id"
									>
										{{ commander.name }}
										— {{ commander.belligerent }}
									</li>
								</ul>
							</div>

							<div v-if="selectedBattle.description?.length">
								<h3>Description</h3>
								<p class="desc">{{ selectedBattle.description }}</p>
							</div>
						</div>

						<p v-else>
							Select a battle on the map.
						</p>
					</div>

				</div>
			</div>

			<div class="map-container">
				<div
					ref="mapElement"
					class="map"
				></div>

				<div class="map-legend">
					<div>
						<span class="legend-dot union"></span>
						Union victory
					</div>

					<div>
						<span class="legend-dot confederate"></span>
						Confederate victory
					</div>

					<div>
						<span class="legend-dot inconclusive"></span>
						Inconclusive
					</div>
				</div>
			</div>
		</div>
	</div>
	<footer class="site-footer">
		<p>
			Battle data adapted from
			<a
				href="https://github.com/jrnold/acw_battle_data"
				target="_blank"
				rel="noopener noreferrer"
			>
				github.com/jrnold/acw_battle_data</a>.
		</p>
	</footer>
</template>

<style scoped>
.desc {
	font-size: 14px;
	line-height: 1.75em;
}
.site-footer {
	margin-top: 2rem;
	padding: 1.5rem 2rem;
	border-top: 1px solid rgba(196, 154, 58, 0.4);
	font-size: 0.875rem;
}

.site-footer p {
	margin: 0;
}

.site-footer a {
	color: #c49a3a;
	text-decoration: underline;
	text-underline-offset: 3px;
}

.site-footer a:hover {
	text-decoration: none;
}

.timeline-slider {
	position: relative;
	height: 24px;
	width:320px;
}

.timeline-track,
.timeline-range {
	position: absolute;
	top: 50%;
	height: 4px;
	border-radius: 999px;
	transform: translateY(-50%);
}

.timeline-track {
	left: 0;
	right: 0;
	background: #d6d3d1;
}

.timeline-range {
	background: #2563eb;
}

.timeline-slider input[type="range"] {
	position: absolute;
	top: 0;
	left: 0;
	width: 100%;
	height: 24px;
	margin: 0;
	background: transparent;
	pointer-events: none;
	appearance: none;
}

.timeline-slider input[type="range"]::-webkit-slider-runnable-track {
	height: 4px;
	background: transparent;
}

.timeline-slider input[type="range"]::-webkit-slider-thumb {
	position: relative;
	z-index: 2;
	width: 18px;
	height: 18px;
	margin-top: -7px;
	border: 2px solid #ffffff;
	border-radius: 50%;
	background: #57534e;
	cursor: grab;
	pointer-events: auto;
	appearance: none;
}

.timeline-slider input[type="range"]::-webkit-slider-thumb:active {
	cursor: grabbing;
}

.timeline-slider input[type="range"]::-moz-range-track {
	height: 4px;
	background: transparent;
}

.timeline-slider input[type="range"]::-moz-range-thumb {
	width: 18px;
	height: 18px;
	border: 2px solid #845A0A;
	border-radius: 50%;
	background: #C49A3A;
	cursor: grab;
	pointer-events: auto;
}

.timeline-labels span {
	font-size: 14px;
	color:#C49A3A;
	font-weight:bold;
}

.timeline-labels span + span{
	float:right;
}

.filters {
	display: flex;
	gap: 1rem;
	margin-bottom: 1rem;
	flex-wrap: wrap;
}

.filters label {
	display: flex;
	flex-direction: column;
	gap: 0.35rem;
	font-size: 0.75rem;
	font-weight: 600;
}

.filters select {
	min-width: 160px;
	padding: 0.6rem 0.75rem;
	border: 1px solid #d6d3d1;
	border-radius: 4px;
	background: #fff;
	font: inherit;
}

.map-legend {
	position: absolute;
	z-index: 1000;
	right: 1rem;
	bottom: 1rem;
	padding: 0.75rem 1rem;
	background: rgba(255, 255, 255, 0.95);
	border-radius: 4px;
	font-size: 0.75rem;
	line-height: 1.8;
	color: #444;
}

.legend-dot {
	display: inline-block;
	width: 8px;
	height: 8px;
	margin-right: 0.4rem;
	border-radius: 50%;
}

.legend-dot.union {
	background: #2563eb;
}

.legend-dot.confederate {
	background: #dc2626;
}

.legend-dot.inconclusive {
	background: #7c3aed;
}

.app {
	padding: 2rem;
}

header {
	margin-bottom: 1.5rem;
}

h1 {
	margin: 0;
	font-size: 2rem;
}

p {
	margin: 0.5rem 0 0;
}

.map {
	width: 100%;
	height: 600px;
	border-radius: 8px;
}
.map :deep(.leaflet-tile-pane) {
	filter:
		sepia(50%)
		saturate(55%)
		brightness(108%)
		contrast(85%);
}

#battleInfo h2,
#battleInfo h3,
.gold {
	color: #C49A3A;
}

.info-and-map {
	content: "";
	display: table;
	clear: both;
	display: flex;
	gap: 4rem;
	width: 100%;
}

.map-container {
	flex: 2;
	min-width: 0;
	order: 1;
	position: relative;
}

.info-container {
	flex: 1;
	min-width: 0;
	order: 2;
}

.map {
	width: 100%;
	height: 560px;
}

@media (max-width:1024px) {
	.info-container {
		width:auto;
		padding: 2rem 0;
		order: 2;
	}

	.map-container {
		width:auto;
		order: 1;
	}
	
	.info-and-map {
		display: flex;
		flex-direction: column;
	}
}
</style>