import express from 'express'
import pool from './db.js'

const app = express()

app.get('/', (req, res) => {
	res.json({
		message: 'Civil War API'
	})
})

app.get('/api/battles', async (req, res) => {
	try {
        const { 
            state, 
            campaign, 
            theater, 
            result,
            battle_type,
            start_date,
            end_date
        } = req.query

        const conditions = []
		const values = []

        if (state) {
			values.push(state)
			conditions.push(`state = $${values.length}`)
		}

        if (battle_type) {
			values.push(battle_type)
			conditions.push(`battle_type = $${values.length}`)
		}

        if (start_date) {
            values.push(start_date)
            conditions.push(`end_date >= $${values.length}`)
        }

        if (end_date) {
            values.push(end_date)
            conditions.push(`start_date <= $${values.length}`)
        }

        if(campaign) {
            values.push(campaign)
            conditions.push(`campaign_code = $${values.length}`)
        }

        if(theater) {
            values.push(theater)
            conditions.push(`theater_code = $${values.length}`)
        }

        if(result) {
            values.push(result)
            conditions.push(`result = $${values.length}`)
        }

        let query = `
			SELECT *
			FROM battles
		`

        if (conditions.length > 0) {
			query += `
				WHERE ${conditions.join(' AND ')}
			`
		}

		query += `
			ORDER BY start_date
		`

		const results = await pool.query(query, values)

		res.json(results.rows)
	} catch (error) {
		console.error(error)

		res.status(500).json({
			error: 'Unable to retrieve battles'
		})
	}
})

app.get('/api/battles/:id', async (req, res) => {
	try {
        const battleId = req.params.id

		const battleResult = await pool.query(`
			SELECT b.id, b.name, b.start_date, b.end_date, b.result, b.results_text,
                b.cwss_url, b.forces_text, b.casualties_text, b.significance,
                b.other_names, b.lat, b.long, b.state, b.cwss_url,
                bt.type, bfd.forces, bfd.description,
                c.name AS campaign_name,
				t.name AS theater_name
			FROM battles b
            JOIN battle_forces_description bfd
                ON b.id = bfd.battle_id
            JOIN battle_types bt
                ON b.battle_type = bt.id
            LEFT JOIN campaigns c 
                ON b.campaign_code = c.id
            LEFT JOIN theaters t
                ON b.theater_code = t.id
            WHERE b.id = $1
		`, [battleId])

        if (battleResult.rows.length === 0) {
			return res.status(404).json({
				error: 'Battle not found'
			})
		}

        const battle = battleResult.rows[0]

        const commandersResult = await pool.query(`
			SELECT
				p.id,
				CONCAT_WS(
                    ' ',
                    p.first_name,
                    COALESCE(p.middle_initial, p.middle_name),
                    p.last_name
                ) AS name,
				bc.belligerent,
                bc.rank
			FROM battle_commanders bc
			JOIN people p
				ON bc.person_id = p.id
			WHERE bc.battle_id = $1
			ORDER BY bc.belligerent, bc.commander_number
		`, [battleId])

        battle.commanders = commandersResult.rows

		res.json(battle)
	} catch (error) {
		console.error(error)

		res.status(500).json({
			error: 'Unable to retrieve battle'
		})
	}
})

app.get('/api/campaigns', async (req, res) => {
	try {
		const result = await pool.query(`
			SELECT id, name, theater_code as theater_id
			FROM campaigns
			ORDER BY name
		`)

		res.json(result.rows)
	} catch (error) {
		console.error(error)
		res.status(500).json({
			error: 'Unable to retrieve campaigns'
		})
	}
})

app.get('/api/theaters', async (req, res) => {
	try {
		const result = await pool.query(`
			SELECT id, name
			FROM theaters
			ORDER BY name
		`)

		res.json(result.rows)
	} catch (error) {
		console.error(error)
		res.status(500).json({
			error: 'Unable to retrieve theaters'
		})
	}
})

app.listen(3000, () => {
	console.log('Server running on http://localhost:3000')
})