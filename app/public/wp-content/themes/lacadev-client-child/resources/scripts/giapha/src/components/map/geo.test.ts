import { describe, expect, it } from '@jest/globals'

import { directionsUrl, hasCoords, parseCoordinateInput } from './geo'

describe('components/map/geo', () => {
  describe('parseCoordinateInput', () => {
    it('đọc toạ độ phân tách bằng dấu phẩy hoặc khoảng trắng và làm tròn 7 số', () => {
      expect(parseCoordinateInput('16.0544, 108.2022')).toEqual({
        lat: 16.0544,
        lng: 108.2022
      })
      expect(parseCoordinateInput('16.05441234 108.20229876')).toEqual({
        lat: 16.0544123,
        lng: 108.2022988
      })
      expect(parseCoordinateInput(' -33.8688, -151.2093 ')).toEqual({
        lat: -33.8688,
        lng: -151.2093
      })
    })

    it('đọc URL Google Maps dạng @lat,lng', () => {
      expect(
        parseCoordinateInput(
          'https://www.google.com/maps/@16.0544,108.2022,17z'
        )
      ).toEqual({
        lat: 16.0544,
        lng: 108.2022
      })
    })

    it('ưu tiên toạ độ ghim !3d!4d hơn tâm bản đồ @lat,lng', () => {
      expect(
        parseCoordinateInput(
          'https://www.google.com/maps/place/Nha+Tho/@16.0500,108.2000,15z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d16.0544!4d108.2022!16s%2Fg%2F11'
        )
      ).toEqual({
        lat: 16.0544,
        lng: 108.2022
      })
    })

    it('đọc URL có tham số q=, query=, ll=, destination=', () => {
      expect(
        parseCoordinateInput('https://maps.google.com/?q=16.0544,108.2022')
      ).toEqual({ lat: 16.0544, lng: 108.2022 })
      expect(
        parseCoordinateInput(
          'https://www.google.com/maps/search/?api=1&query=16.0544%2C108.2022'
        )
      ).toEqual({ lat: 16.0544, lng: 108.2022 })
      expect(
        parseCoordinateInput(
          'https://maps.google.com/maps?ll=16.0544,108.2022&z=16'
        )
      ).toEqual({ lat: 16.0544, lng: 108.2022 })
      expect(
        parseCoordinateInput(
          'https://www.google.com/maps/dir/?api=1&destination=16.0544,108.2022'
        )
      ).toEqual({ lat: 16.0544, lng: 108.2022 })
    })

    it('từ chối link rút gọn, ngoài phạm vi và chuỗi rác', () => {
      expect(
        parseCoordinateInput('https://maps.app.goo.gl/abc123XYZ')
      ).toBeNull()
      expect(parseCoordinateInput('https://goo.gl/maps/abc123XYZ')).toBeNull()
      expect(parseCoordinateInput('95.1234, 108.2022')).toBeNull()
      expect(parseCoordinateInput('16.0544, 181.0')).toBeNull()
      expect(parseCoordinateInput('Nghĩa trang nhân dân xã A')).toBeNull()
      expect(parseCoordinateInput('   ')).toBeNull()
    })
  })

  describe('directionsUrl & hasCoords', () => {
    it('tạo đúng URL chỉ đường Google Maps', () => {
      expect(directionsUrl(16.0544, 108.2022)).toBe(
        'https://www.google.com/maps/dir/?api=1&destination=16.0544,108.2022'
      )
    })

    it('nhận diện hợp lệ cho grave_lat / grave_lng', () => {
      expect(hasCoords({ grave_lat: 16.0544, grave_lng: 108.2022 })).toBe(true)
      expect(hasCoords({ grave_lat: null, grave_lng: 108.2022 })).toBe(false)
      expect(hasCoords({ grave_lat: 95, grave_lng: 108.2022 })).toBe(false)
    })
  })
})
